export interface ListInput {
  values: number[];
}
export interface ListValueInput extends ListInput {
  value: number;
}
export type InsertPosition = 'head' | 'tail' | 'index';
export interface ListInsertInput extends ListValueInput {
  position: InsertPosition;
  index: number;
}

/** A list plus the position of the node the page acts on. */
export interface ListIndexInput extends ListInput {
  index: number;
}
