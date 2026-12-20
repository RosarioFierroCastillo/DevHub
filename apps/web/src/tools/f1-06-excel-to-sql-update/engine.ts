import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { LIMITS } from '@/core/limits';
import {
  formatSqlLiteral,
  isExplicitNullToken,
  quoteSqlIdentifier,
  type EmptyCellPolicy,
  type InferredColumnType,
  type TabularDataset,
} from '@/core/tabular/tabularImporter';

export interface SqlUpdateColumnConfig {
  sourceIndex: number;
  targetName: string;
  dataType: InferredColumnType;
  role: 'key' | 'set' | 'ignore';
}

export interface SqlUpdateOptions {
  tableName: string;
  dialect: SqlDialect;
  columns: SqlUpdateColumnConfig[];
  emptyCellPolicy: EmptyCellPolicy;
  wrapInTransaction: boolean;
}

export interface SqlUpdateOutput {
  sql: string;
  statementCount: number;
  keyColumnNames: string[];
  updatedColumnNames: string[];
}

export function buildDefaultUpdateColumns(dataset: TabularDataset): SqlUpdateColumnConfig[] {
  return dataset.columns.map((c, idx) => ({
    sourceIndex: c.index,
    targetName: c.name,
    dataType: c.inferredType,
    role: idx === 0 ? 'key' : 'set',
  }));
}

export function generateSqlUpdate(
  dataset: TabularDataset,
  options: SqlUpdateOptions
): ToolResult<SqlUpdateOutput> {
  const tableTrimmed = options.tableName.trim();
  if (!tableTrimmed) {
    return fail('EMPTY_TABLE_NAME', 'Especifica el nombre de la tabla destino.');
  }

  if (dataset.rows.length === 0) {
    return fail('EMPTY_ROWS', 'No hay filas de datos para generar sentencias UPDATE.');
  }
  if (dataset.rows.length > LIMITS.MAX_SQL_ROWS) {
    return fail(
      'SQL_ROW_LIMIT',
      `La entrada supera el límite máximo de ${LIMITS.MAX_SQL_ROWS} sentencias SQL.`
    );
  }

  const keyCols = options.columns.filter((c) => c.role === 'key' && c.targetName.trim().length > 0);
  const setCols = options.columns.filter((c) => c.role === 'set' && c.targetName.trim().length > 0);

  if (keyCols.length === 0) {
    return fail(
      'MISSING_KEY_COLUMNS',
      'Debes seleccionar al menos una columna clave única para la cláusula WHERE. Nunca se genera UPDATE sin WHERE.'
    );
  }

  if (setCols.length === 0) {
    return fail(
      'MISSING_SET_COLUMNS',
      'Selecciona al menos una columna a modificar para la cláusula SET.'
    );
  }

  const seenKeys = new Map<string, number>();
  const statements: string[] = [];
  const quotedTable = quoteSqlIdentifier(tableTrimmed, options.dialect);

  for (let rIdx = 0; rIdx < dataset.rows.length; rIdx++) {
    const row = dataset.rows[rIdx] ?? [];
    const rowNumber = rIdx + 1;

    const wherePredicates: string[] = [];
    const keyTupleParts: string[] = [];

    for (const kCol of keyCols) {
      const rawVal = row[kCol.sourceIndex] ?? '';
      if (rawVal.trim().length === 0 || isExplicitNullToken(rawVal)) {
        return fail(
          'EMPTY_OR_NULL_KEY',
          `La fila ${rowNumber} contiene un valor vacío o NULL en la columna clave '${kCol.targetName}'. Toda clave de UPDATE debe ser explícita y no nula.`
        );
      }

      const formattedKey = formatSqlLiteral(rawVal, kCol.dataType, options.dialect, 'empty-string');
      if (!formattedKey.ok) {
        return fail(
          'INVALID_KEY_VALUE',
          `Fila ${rowNumber}, clave '${kCol.targetName}': ${formattedKey.error}`
        );
      }

      keyTupleParts.push(formattedKey.sql);
      const quotedKeyCol = quoteSqlIdentifier(kCol.targetName, options.dialect);
      wherePredicates.push(`${quotedKeyCol} = ${formattedKey.sql}`);
    }

    const compositeKeyId = JSON.stringify(keyTupleParts);
    const existingRow = seenKeys.get(compositeKeyId);
    if (existingRow !== undefined) {
      return fail(
        'DUPLICATE_KEY',
        `Clave duplicada detectada entre las filas ${existingRow} y ${rowNumber} (${keyTupleParts.join(', ')}). La clave de UPDATE debe ser única.`
      );
    }
    seenKeys.set(compositeKeyId, rowNumber);

    const setAssignments: string[] = [];
    for (const sCol of setCols) {
      const rawVal = row[sCol.sourceIndex] ?? '';
      const formattedVal = formatSqlLiteral(
        rawVal,
        sCol.dataType,
        options.dialect,
        options.emptyCellPolicy
      );
      if (!formattedVal.ok) {
        return fail(
          'INVALID_SET_VALUE',
          `Fila ${rowNumber}, columna '${sCol.targetName}': ${formattedVal.error}`
        );
      }
      const quotedSetCol = quoteSqlIdentifier(sCol.targetName, options.dialect);
      setAssignments.push(`${quotedSetCol} = ${formattedVal.sql}`);
    }

    // Defensive invariant: never emit UPDATE without non-empty WHERE
    if (wherePredicates.length === 0) {
      return fail('UNSAFE_UPDATE_BLOCKED', 'Bloqueo de seguridad: UPDATE sin WHERE prohibido.');
    }

    statements.push(
      `UPDATE ${quotedTable}\nSET ${setAssignments.join(', ')}\nWHERE ${wherePredicates.join(' AND ')};`
    );
  }

  const lines: string[] = [];
  if (options.wrapInTransaction) {
    lines.push(options.dialect === 'sqlserver' ? 'BEGIN TRANSACTION;' : 'BEGIN;');
    lines.push('');
  }
  lines.push(statements.join('\n\n'));
  if (options.wrapInTransaction) {
    lines.push('');
    lines.push(options.dialect === 'sqlserver' ? 'COMMIT TRANSACTION;' : 'COMMIT;');
  }

  const keyNames = keyCols.map((c) => c.targetName.trim());
  const setNames = setCols.map((c) => c.targetName.trim());

  const warnings: string[] = [
    `Se generaron ${statements.length} sentencias UPDATE filtradas por clave (${keyNames.join(', ')}) modificando (${setNames.join(', ')}).`,
    'Verifica siempre un respaldo previo y valida el conteo de filas afectadas dentro de una transacción antes de confirmar cambios.',
  ];

  return ok(
    {
      sql: lines.join('\n'),
      statementCount: statements.length,
      keyColumnNames: keyNames,
      updatedColumnNames: setNames,
    },
    warnings
  );
}
