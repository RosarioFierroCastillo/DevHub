import type { PDFImage } from 'pdf-lib';

/** Measures are in points unless noted. Colours are six hex digits. */
export interface TextStyle {
  font: string;
  size: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  highlight?: string;
  shift?: 'super' | 'sub';
  link?: string;
}

export interface Picture {
  image: PDFImage;
  /** Size in pixels */
  width: number;
  height: number;
}
/** Part of the picture hidden on each side, from 0 to 1 */
export type Crop = [left: number, top: number, right: number, bottom: number];

export type Inline =
  | { kind: 'text'; text: string; style: TextStyle }
  | { kind: 'tab'; style: TextStyle }
  | { kind: 'break'; style: TextStyle }
  | { kind: 'page-number'; total: boolean; text: string; style: TextStyle }
  | { kind: 'image'; picture: Picture; width: number; height: number; crop?: Crop };

export type Align = 'left' | 'center' | 'right' | 'justify';
export interface TabStop {
  at: number;
  align: 'left' | 'center' | 'right';
  leader?: string;
}
export interface Stroke {
  color: string;
  width: number;
  dash?: boolean;
}
export type Edges<T> = Partial<Record<'top' | 'right' | 'bottom' | 'left', T>>;

export interface Position {
  from: 'page' | 'margin' | 'text';
  offset?: number;
  align?: 'left' | 'center' | 'right' | 'top' | 'bottom';
}
/** A picture or text box placed at a point of the page */
export interface Floating {
  x: Position;
  y: Position;
  width: number;
  height: number;
  behind: boolean;
  wrap: 'none' | 'square' | 'block';
  picture?: Picture;
  crop?: Crop;
  fill?: string;
  stroke?: Stroke;
  blocks?: Block[];
  inset?: number;
}

export interface Paragraph {
  kind: 'paragraph';
  inlines: Inline[];
  /** Size and font of an empty line */
  base: TextStyle;
  align: Align;
  left: number;
  right: number;
  /** Extra indent of the first line; negative when it hangs */
  first: number;
  before: number;
  after: number;
  line: { rule: 'auto' | 'exact' | 'atLeast'; value: number };
  tabs: TabStop[];
  marker?: { text: string; style: TextStyle };
  fill?: string;
  borders?: Edges<Stroke>;
  pageBreak?: boolean;
  columnBreak?: boolean;
  keepNext?: boolean;
  keepLines?: boolean;
  floating?: Floating[];
}

export interface Cell {
  span: number;
  merge?: 'start' | 'continue';
  blocks: Block[];
  fill?: string;
  borders: Edges<Stroke>;
  padding: Required<Edges<number>>;
  vertical: 'top' | 'middle' | 'bottom';
}
export interface Row {
  cells: Cell[];
  height?: number;
  exact?: boolean;
  header?: boolean;
  whole?: boolean;
  /** Empty columns before the first cell */
  skip?: number;
}
export interface Table {
  kind: 'table';
  columns: number[];
  rows: Row[];
  align: 'left' | 'center' | 'right';
  indent: number;
}
export type Block = Paragraph | Table;

export const plainStyle = (size = 11, font = 'Arial'): TextStyle => ({ font, size, color: '000000' });
export const paragraph = (inlines: Inline[], extra: Partial<Paragraph> = {}): Paragraph => ({
  kind: 'paragraph', inlines, base: extra.base ?? plainStyle(), align: 'left', left: 0, right: 0, first: 0, before: 0, after: 0, line: { rule: 'auto', value: 1 }, tabs: [], ...extra,
});

/** Every piece of text in a set of blocks, to know in advance which fonts are needed */
export function* textsOf(blocks: Iterable<Block>): Generator<string> {
  for (const b of blocks) {
    if (b.kind === 'table') {
      for (const r of b.rows) for (const c of r.cells) yield* textsOf(c.blocks);
      continue;
    }
    if (b.marker) yield b.marker.text;
    for (const i of b.inlines) if (i.kind === 'text') yield i.text;
    for (const f of b.floating ?? []) if (f.blocks) yield* textsOf(f.blocks);
  }
}
