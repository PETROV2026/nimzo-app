import { pumpRunColumns } from '../../../../packages/shared/src/pump-chart-svg.ts';

export type PumpResultKey =
  'label' | 'flow' | 'adjustedFlow' | 'net' | 'adjusted' | 'minimum' | 'result';

const keys: PumpResultKey[] = [
  'label',
  'flow',
  'adjustedFlow',
  'net',
  'adjusted',
  'minimum',
  'result',
];

const rawReadings = new Set<PumpResultKey>(['flow', 'net']);

export const compactResultsWidth = 760;

export function pumpResultColumns(width: number) {
  const columns = keys.map((key, index) => ({ key, title: pumpRunColumns[index] }));
  return width < compactResultsWidth
    ? columns.filter((column) => !rawReadings.has(column.key))
    : columns;
}
