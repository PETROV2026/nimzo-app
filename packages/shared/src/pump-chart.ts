import { formatAnswerNumber } from './answer-format.ts';
import type { FormTable } from './form-definition.ts';
import { formDefinitionFor } from './form-registry.ts';

export type ChartPoint = { x: number; y: number };

export type RunResult = {
  id: string;
  label: string;
  flow: number;
  adjustedFlow: number;
  net: number;
  adjusted: number;
  expected?: number;
  minimum?: number;
  passed?: boolean;
};

export type ChartAxes = { maxX: number; xStep: number; maxY: number; yStep: number };

export type PumpVerdict = 'acceptable' | 'not_acceptable';

export type PumpChartData = {
  runs: RunResult[];
  test: ChartPoint[];
  adjusted: ChartPoint[];
  factory: ChartPoint[];
  acceptance: ChartPoint[];
  axes: ChartAxes;
  verdict?: PumpVerdict;
};

type Values = Record<string, unknown>;

const acceptanceShare = 0.95;

const runsTableId = 'performance_runs';

function runLabels() {
  const nodes = formDefinitionFor('pump_performance_test')?.sections.flatMap((s) => s.children);
  const table = nodes?.find(
    (node): node is FormTable => node.type === 'table' && node.id === runsTableId,
  );
  return new Map(table?.rows.map((row) => [row.id, row.label]));
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const number = Number(value.trim().replace(',', '.'));
  return Number.isFinite(number) ? number : undefined;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export function adjustedPressure({
  discharge,
  suction,
  ratedSpeed,
  speed,
}: {
  discharge: number;
  suction: number;
  ratedSpeed?: number;
  speed?: number;
}) {
  const net = discharge - suction;
  if (ratedSpeed === undefined || speed === undefined) return round2(net);
  if (speed === 0) return 0;
  return round2(net * (ratedSpeed / speed) ** 2);
}

export function adjustedFlow(flow: number, ratedSpeed?: number, speed?: number) {
  if (ratedSpeed === undefined || speed === undefined || speed === 0) return flow;
  return round2(flow * (ratedSpeed / speed));
}

export function churnPressure(ratedPressure: number, maxPressure?: number) {
  return maxPressure !== undefined && maxPressure > 0 ? maxPressure : ratedPressure * 1.2;
}

export function pressureAt150(ratedPressure: number, plateValue?: number) {
  return plateValue !== undefined && plateValue > 0 ? plateValue : ratedPressure * 0.65;
}

export function expectedFactoryPressure(
  flow: number,
  ratedFlow: number,
  ratedPressure: number,
  churn: number,
  at150: number,
) {
  if (ratedFlow <= 0) return ratedPressure;
  if (flow <= 0) return churn;
  if (flow <= ratedFlow) return churn + (ratedPressure - churn) * (flow / ratedFlow);
  const maxFlow = ratedFlow * 1.5;
  if (flow <= maxFlow) {
    return ratedPressure + (at150 - ratedPressure) * ((flow - ratedFlow) / (maxFlow - ratedFlow));
  }
  const slope = (at150 - ratedPressure) / (maxFlow - ratedFlow);
  return at150 + slope * (flow - maxFlow);
}

export function niceStep(range: number, targetTicks: number) {
  const raw = range / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    if (raw <= multiple * magnitude) return multiple * magnitude;
  }
  return 10 * magnitude;
}

function runNumber(id: string) {
  const match = /(\d+)$/.exec(id);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export function pumpChartData(values: Values): PumpChartData | undefined {
  const ratedFlow = toNumber(values.rated_flow);
  const ratedPressure = toNumber(values.rated_pressure);
  const ratedSpeed = toNumber(values.rated_speed);
  const hasPlate =
    ratedFlow !== undefined && ratedFlow > 0 && ratedPressure !== undefined && ratedPressure > 0;

  const churn = hasPlate ? churnPressure(ratedPressure, toNumber(values.max_pressure)) : 0;
  const at150 = hasPlate ? pressureAt150(ratedPressure, toNumber(values.pressure_150)) : 0;
  const factory: ChartPoint[] = hasPlate
    ? [
        { x: 0, y: churn },
        { x: ratedFlow, y: ratedPressure },
        { x: ratedFlow * 1.5, y: at150 },
      ]
    : [];
  const acceptance = factory.map((point) => ({ x: point.x, y: point.y * acceptanceShare }));

  const labels = runLabels();
  const table =
    values[runsTableId] && typeof values[runsTableId] === 'object'
      ? (values[runsTableId] as Record<string, Values | undefined>)
      : {};
  const runs = Object.entries(table)
    .sort(([a], [b]) => runNumber(a) - runNumber(b))
    .flatMap(([id, run]): RunResult[] => {
      const flow = toNumber(run?.flow_gpm);
      const discharge = toNumber(run?.discharge_pressure);
      const suction = toNumber(run?.suction_pressure);
      if (flow === undefined || discharge === undefined || suction === undefined) return [];
      const speed = ratedSpeed === undefined ? undefined : toNumber(run?.speed);
      const adjusted = adjustedPressure({ discharge, suction, ratedSpeed, speed });
      if (adjusted <= 0) return [];
      const corrected = adjustedFlow(flow, ratedSpeed, speed);
      const label = labels.get(id) ?? id;
      const net = discharge - suction;
      if (!hasPlate) return [{ id, label, flow, adjustedFlow: corrected, net, adjusted }];
      const expected = expectedFactoryPressure(corrected, ratedFlow, ratedPressure, churn, at150);
      const minimum = expected * acceptanceShare;
      return [
        {
          id,
          label,
          flow,
          adjustedFlow: corrected,
          net,
          adjusted,
          expected,
          minimum,
          passed: adjusted >= minimum,
        },
      ];
    });

  if (!hasPlate && runs.length === 0) return undefined;

  const test = [...runs]
    .sort((a, b) => a.flow - b.flow)
    .map((run) => ({ x: run.flow, y: run.net }));
  const adjusted = [...runs]
    .sort((a, b) => a.adjustedFlow - b.adjustedFlow)
    .map((run) => ({ x: run.adjustedFlow, y: run.adjusted }));
  const all = [...test, ...adjusted, ...factory, ...acceptance];
  const maxFlow = Math.max(0, ...all.map((point) => point.x));
  const maxPsi = Math.max(0, ...all.map((point) => point.y));
  const xStep = hasPlate ? ratedFlow / 2 : niceStep(Math.max(maxFlow, 1), 4);
  const yStep = niceStep(Math.max(maxPsi, 1), 4);
  const stepCeil = Math.ceil(Math.max(maxFlow, xStep) / xStep) * xStep;
  const maxX = stepCeil - maxFlow > xStep * 0.5 ? maxFlow + xStep * 0.12 : stepCeil;
  const maxY = Math.ceil((maxPsi * 1.08) / yStep) * yStep;

  const verdict =
    hasPlate && runs.length > 0
      ? runs.every((run) => run.passed)
        ? 'acceptable'
        : 'not_acceptable'
      : undefined;

  return { runs, test, adjusted, factory, acceptance, axes: { maxX, xStep, maxY, yStep }, verdict };
}

export type PumpSeriesKey = 'test' | 'adjusted' | 'factory' | 'acceptance';

export const pumpSeriesLabels: Record<PumpSeriesKey, string> = {
  test: 'Desempeño en prueba',
  adjusted: 'Ajuste de velocidad',
  factory: 'Datos de fábrica',
  acceptance: 'Aceptación NFPA 25 (−5 %)',
};

export const pumpRunColumns: { label: string; unit?: string }[] = [
  { label: 'Punto de prueba' },
  { label: 'Flujo', unit: 'GPM' },
  { label: 'Flujo ajustado', unit: 'GPM' },
  { label: 'Neta', unit: 'PSI' },
  { label: 'Presión ajustada', unit: 'PSI' },
  { label: 'Mínimo', unit: 'PSI' },
  { label: 'Resultado' },
];

export const pumpVerdicts: Record<PumpVerdict, { label: string; detail: string }> = {
  acceptable: {
    label: 'Aceptable',
    detail: 'Todas las corridas cumplen con el 95 % de la curva de fábrica.',
  },
  not_acceptable: {
    label: 'No aceptable',
    detail: 'Al menos una corrida queda debajo del 95 % de la curva de fábrica.',
  },
};

export function runResultLabel(passed?: boolean) {
  if (passed === undefined) return 'Sin datos de placa';
  return passed ? 'Cumple' : 'No cumple';
}

export const formatPumpValue = (value?: number) =>
  value === undefined ? '—' : formatAnswerNumber(value);
