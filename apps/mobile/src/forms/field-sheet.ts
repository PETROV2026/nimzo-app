import type { FormField, FormNode } from '@nimzo/shared';

type SheetField = Extract<FormField, { type: 'text' | 'date' | 'time' | 'select' }>;

const twoColumnsWidth = 720;

function isSheetField(node: FormNode): node is SheetField {
  if (node.type === 'text') return !node.multiline;
  return node.type === 'date' || node.type === 'time' || node.type === 'select';
}

export function sheetFields(nodes: FormNode[]): SheetField[] | null {
  if (nodes.length === 0 || !nodes.every(isSheetField)) return null;
  return nodes as SheetField[];
}

export function sheetRows<T>(items: T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += columns) {
    rows.push(items.slice(index, index + columns));
  }
  return rows;
}

export function sheetColumns(width: number) {
  return width >= twoColumnsWidth ? 2 : 1;
}
