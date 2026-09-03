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
