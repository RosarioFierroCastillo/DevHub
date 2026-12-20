import type { SqlDialect, SupportedLocale } from '@/core/contracts';
import type {
  EmptyCellPolicy,
  InferredColumnType,
  TabularDataset,
} from '@/core/tabular/tabularImporter';

export const MIN_INSERT_BATCH_SIZE = 1;
export const MAX_INSERT_BATCH_SIZE = 1_000;
export const DEFAULT_INSERT_BATCH_SIZE = 100;
export const SQL_INSERT_PREVIEW_ROWS = 25;

export interface SqlInsertColumnConfig {
  sourceIndex: number;
  included: boolean;
  targetName: string;
  dataType: InferredColumnType;
}

export interface SqlInsertOptions {
  tableName: string;
  dialect: SqlDialect;
  columns: SqlInsertColumnConfig[];
  emptyCellPolicy: EmptyCellPolicy;
  batchSize: number;
  wrapInTransaction: boolean;
  locale?: SupportedLocale;
}

export interface SqlInsertCellError {
  rowNumber: number;
  columnIndex: number;
  columnName: string;
  rawValue: string;
  reason: string;
}

export interface SqlInsertPreviewRow {
  rowNumber: number;
  cells: string[];
}

export interface SqlInsertOutput {
  sql: string;
  rowCount: number;
  statementCount: number;
  includedColumnNames: string[];
  previewHeaders: string[];
  previewRows: SqlInsertPreviewRow[];
}

export function buildDefaultInsertColumns(dataset: TabularDataset): SqlInsertColumnConfig[] {
  return dataset.columns.map((col) => ({
    sourceIndex: col.index,
    included: true,
    targetName: col.name,
    dataType: col.inferredType,
  }));
}

export const DEFAULT_SQL_INSERT_OPTIONS: Omit<SqlInsertOptions, 'columns'> = {
  tableName: 'public.catalogo_sensores',
  dialect: 'postgresql',
  emptyCellPolicy: 'null',
  batchSize: DEFAULT_INSERT_BATCH_SIZE,
  wrapInTransaction: true,
};
