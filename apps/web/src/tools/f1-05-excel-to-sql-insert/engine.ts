import { fail, ok, type ToolResult } from '@/core/contracts';
import { LIMITS } from '@/core/limits';
import {
  formatSqlLiteral,
  quoteSqlIdentifier,
  type TabularDataset,
} from '@/core/tabular/tabularImporter';
import {
  MAX_INSERT_BATCH_SIZE,
  MIN_INSERT_BATCH_SIZE,
  SQL_INSERT_PREVIEW_ROWS,
  type SqlInsertCellError,
  type SqlInsertColumnConfig,
  type SqlInsertOptions,
  type SqlInsertOutput,
  type SqlInsertPreviewRow,
} from './schema';

export function generateSqlInsert(
  dataset: TabularDataset,
  options: SqlInsertOptions
): ToolResult<SqlInsertOutput> {
  const isEn = options.locale === 'en';

  if (!dataset || !Array.isArray(dataset.columns) || dataset.columns.length === 0) {
    return fail(
      'TABULAR_NO_COLUMNS',
      isEn
        ? 'The tabular dataset does not contain any columns.'
        : 'El conjunto de datos tabular no contiene columnas.'
    );
  }

  if (!Array.isArray(dataset.rows) || dataset.rows.length === 0) {
    return fail(
      'TABULAR_NO_ROWS',
      isEn
        ? 'The tabular dataset does not contain any data rows.'
        : 'El conjunto de datos tabular no contiene filas de datos.'
    );
  }

  if (dataset.rows.length > LIMITS.MAX_SQL_ROWS) {
    return fail(
      'SQL_ROW_LIMIT_EXCEEDED',
      isEn
        ? `Row count (${dataset.rows.length}) exceeds the maximum limit of ${LIMITS.MAX_SQL_ROWS} SQL rows.`
        : `La cantidad de filas (${dataset.rows.length}) excede el límite máximo de ${LIMITS.MAX_SQL_ROWS} filas SQL.`
    );
  }

  const trimmedTable = options.tableName.trim();
  if (trimmedTable.length === 0) {
    return fail(
      'INVALID_TABLE_NAME',
      isEn
        ? 'Specify a valid target table name (e.g. public.items or dbo.Items).'
        : 'Especifica un nombre de tabla destino válido (ej. public.articulos o dbo.Articulos).'
    );
  }

  if (
    !Number.isInteger(options.batchSize) ||
    options.batchSize < MIN_INSERT_BATCH_SIZE ||
    options.batchSize > MAX_INSERT_BATCH_SIZE
  ) {
    return fail(
      'INVALID_BATCH_SIZE',
      isEn
        ? `Batch size must be an integer between ${MIN_INSERT_BATCH_SIZE} and ${MAX_INSERT_BATCH_SIZE}.`
        : `El tamaño de lote debe ser un entero entre ${MIN_INSERT_BATCH_SIZE} y ${MAX_INSERT_BATCH_SIZE}.`
    );
  }

  const activeColumns: SqlInsertColumnConfig[] = [];
  const seenNames = new Set<string>();

  for (const col of options.columns) {
    if (!col.included) continue;
    if (col.sourceIndex < 0 || col.sourceIndex >= dataset.columns.length) {
      return fail(
        'INVALID_COLUMN_INDEX',
        isEn
          ? `Column source index ${col.sourceIndex} is out of bounds.`
          : `El índice de columna origen ${col.sourceIndex} está fuera de rango.`
      );
    }
    const cleanTarget = col.targetName.trim();
    if (cleanTarget.length === 0) {
      return fail(
        'EMPTY_COLUMN_NAME',
        isEn
          ? `Included column #${col.sourceIndex + 1} has an empty target name.`
          : `La columna incluida #${col.sourceIndex + 1} tiene el nombre destino vacío.`
      );
    }
    const lowerTarget = cleanTarget.toLowerCase();
    if (seenNames.has(lowerTarget)) {
      return fail(
        'DUPLICATE_TARGET_COLUMN',
        isEn
          ? `Duplicate target column name '${cleanTarget}'.`
          : `Nombre de columna destino duplicado '${cleanTarget}'.`
      );
    }
    seenNames.add(lowerTarget);
    activeColumns.push({
      sourceIndex: col.sourceIndex,
      included: true,
      targetName: cleanTarget,
      dataType: col.dataType,
    });
  }

  if (activeColumns.length === 0) {
    return fail(
      'NO_INCLUDED_COLUMNS',
      isEn
        ? 'Select at least one column to include in the INSERT script.'
        : 'Selecciona al menos una columna para incluir en el script INSERT.'
    );
  }

  const quotedTable = quoteSqlIdentifier(trimmedTable, options.dialect);
  const includedColumnNames = activeColumns.map((c) => c.targetName);
  const quotedColList = activeColumns
    .map((c) => quoteSqlIdentifier(c.targetName, options.dialect))
    .join(', ');

  const cellErrors: SqlInsertCellError[] = [];
  const formattedRowTuples: string[] = [];
  const previewRows: SqlInsertPreviewRow[] = [];

  for (let rIdx = 0; rIdx < dataset.rows.length; rIdx++) {
    const row = dataset.rows[rIdx] ?? [];
    const rowNumber = rIdx + 1;
    const sqlLiterals: string[] = [];
    const previewCells: string[] = [];

    for (const col of activeColumns) {
      const rawCell = row[col.sourceIndex] ?? '';
      if (rIdx < SQL_INSERT_PREVIEW_ROWS) {
        previewCells.push(rawCell);
      }

      const lit = formatSqlLiteral(
        rawCell,
        col.dataType,
        options.dialect,
        options.emptyCellPolicy
      );
      if (!lit.ok) {
        if (cellErrors.length < 25) {
          cellErrors.push({
            rowNumber,
            columnIndex: col.sourceIndex,
            columnName: col.targetName,
            rawValue: rawCell,
            reason: lit.error,
          });
        }
      } else {
        sqlLiterals.push(lit.sql);
      }
    }

    if (rIdx < SQL_INSERT_PREVIEW_ROWS) {
      previewRows.push({
        rowNumber,
        cells: previewCells,
      });
    }

    if (cellErrors.length === 0) {
      formattedRowTuples.push(`(${sqlLiterals.join(', ')})`);
    }
  }

  if (cellErrors.length > 0) {
    const first = cellErrors[0]!;
    const suffix =
      cellErrors.length > 1
        ? isEn
          ? ` (+${cellErrors.length - 1} more errors)`
          : ` (+${cellErrors.length - 1} errores adicionales)`
        : '';
    return fail(
      'CELL_TYPE_ERROR',
      isEn
        ? `Row ${first.rowNumber}, column '${first.columnName}': ${first.reason}${suffix}.`
        : `Fila ${first.rowNumber}, columna '${first.columnName}': ${first.reason}${suffix}.`,
      { errors: cellErrors }
    );
  }

  const statements: string[] = [];
  for (let offset = 0; offset < formattedRowTuples.length; offset += options.batchSize) {
    const batch = formattedRowTuples.slice(offset, offset + options.batchSize);
    if (batch.length === 1) {
      statements.push(`INSERT INTO ${quotedTable} (${quotedColList})\nVALUES ${batch[0]};`);
    } else {
      statements.push(
        `INSERT INTO ${quotedTable} (${quotedColList})\nVALUES\n  ${batch.join(',\n  ')};`
      );
    }
  }

  let sql = statements.join('\n\n');
  if (options.wrapInTransaction) {
    if (options.dialect === 'sqlserver') {
      sql = `BEGIN TRANSACTION;\n\n${sql}\n\nCOMMIT TRANSACTION;`;
    } else {
      sql = `BEGIN;\n\n${sql}\n\nCOMMIT;`;
    }
  }

  const warnings: string[] = [
    isEn
      ? `Generated ${statements.length} INSERT statement(s) for ${dataset.rows.length} row(s). Review column types, verify database backups, and validate in staging before executing in an external SQL client. This tool never connects to or executes SQL.`
      : `Se generaron ${statements.length} sentencia(s) INSERT para ${dataset.rows.length} fila(s). Revisa los tipos de columna, verifica respaldos y valida en un entorno de pruebas antes de ejecutar en un cliente SQL externo. Esta herramienta jamás se conecta ni ejecuta SQL.`,
  ];

  return ok(
    {
      sql,
      rowCount: dataset.rows.length,
      statementCount: statements.length,
      includedColumnNames,
      previewHeaders: includedColumnNames,
      previewRows,
    },
    warnings
  );
}
