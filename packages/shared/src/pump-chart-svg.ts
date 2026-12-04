import type { ChartPoint, PumpChartData, RunResult } from './pump-chart.ts';

export const pumpChartSeries = {
  test: { label: 'Desempeño en prueba', color: '#FFBA49', dashed: false },
  adjusted: { label: 'Ajuste de velocidad', color: '#19827E', dashed: false },
  factory: { label: 'Datos de fábrica', color: '#000000', dashed: false },
  acceptance: { label: 'Aceptación NFPA 25 (−5 %)', color: '#E4572E', dashed: true },
} as const;

export const pumpRunColumns = [
  'Punto de prueba',
  'Flujo (GPM)',
  'Flujo ajustado (GPM)',
  'Neta (PSI)',
  'Presión ajustada (PSI)',
  'Mínimo (PSI)',
  'Resultado',
];

const failColor = '#B64524';
const gridColor = '#E4E3E4';
const axisColor = '#888589';
const mutedColor = '#484349';
const width = 640;
const height = 340;
const padding = { left: 56, right: 20, top: 28, bottom: 44 };

const formatter = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });

export function formatChartNumber(value: number | undefined) {
  return value === undefined ? '—' : formatter.format(value);
}

export function pumpRunCells(run: RunResult) {
  return [
    run.label,
    formatChartNumber(run.flow),
    formatChartNumber(run.adjustedFlow),
    formatChartNumber(run.net),
    formatChartNumber(run.adjusted),
    formatChartNumber(run.minimum),
    run.passed === undefined ? 'Sin datos de placa' : run.passed ? 'Cumple' : 'No cumple',
  ];
}

export function pumpVerdictText(verdict: NonNullable<PumpChartData['verdict']>) {
  return verdict === 'acceptable'
    ? 'Todas las corridas cumplen con el 95 % de la curva de fábrica. Resultado sugerido: Aceptable.'
    : 'Al menos una corrida queda debajo del 95 % de la curva de fábrica. Resultado sugerido: No aceptable.';
}

function ticks(max: number, step: number) {
  return Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, index) => index * step);
}

export function pumpChartSvg(data: PumpChartData) {
  const { maxX, xStep, maxY, yStep } = data.axes;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const px = (x: number) => (padding.left + (x / maxX) * plotWidth).toFixed(1);
  const py = (y: number) => (padding.top + (1 - y / maxY) * plotHeight).toFixed(1);
  const points = (line: ChartPoint[]) =>
    line.map((point) => `${px(point.x)},${py(point.y)}`).join(' ');
  const polyline = (line: ChartPoint[], color: string, stroke: number, dashed = false) =>
    line.length > 1
      ? `<polyline points="${points(line)}" fill="none" stroke="${color}" stroke-width="${stroke}"${dashed ? ' stroke-dasharray="10 8"' : ''}/>`
      : '';
  const dots = (line: ChartPoint[], color: string, radius: number) =>
    line
      .map(
        (point) =>
          `<circle cx="${px(point.x)}" cy="${py(point.y)}" r="${radius}" fill="${color}"/>`,
      )
      .join('');
  const xTicks = ticks(maxX, xStep);
  const yTicks = ticks(maxY, yStep);
  const grid = [
    ...xTicks.map((tick) => `M${px(tick)} ${py(0)}V${py(maxY)}`),
    ...yTicks.map((tick) => `M${px(0)} ${py(tick)}H${px(maxX)}`),
  ].join('');
  const labels = [
    ...yTicks.map(
      (tick) =>
        `<text x="${padding.left - 8}" y="${py(tick)}" text-anchor="end" dominant-baseline="middle">${formatChartNumber(tick)}</text>`,
    ),
    ...xTicks.map(
      (tick) =>
        `<text x="${px(tick)}" y="${height - padding.bottom + 18}" text-anchor="middle">${formatChartNumber(tick)}</text>`,
    ),
  ].join('');
  const adjustedRuns = [...data.runs]
    .sort((a, b) => a.adjustedFlow - b.adjustedFlow)
    .map(
      (run) =>
        `<circle cx="${px(run.adjustedFlow)}" cy="${py(run.adjusted)}" r="6.5" fill="${run.passed === false ? failColor : pumpChartSeries.adjusted.color}"/>`,
    )
    .join('');
  const { test, adjusted, factory, acceptance } = pumpChartSeries;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Curva de desempeño, flujo contra presión, con ${data.runs.length} corridas" font-family="Inter, Arial, sans-serif" font-size="11" fill="${mutedColor}">`,
    `<path d="${grid}" stroke="${gridColor}" stroke-width="1" fill="none"/>`,
    `<path d="M${px(0)} ${py(maxY)}V${py(0)}H${px(maxX)}" stroke="${axisColor}" stroke-width="2" fill="none"/>`,
    polyline(data.acceptance, acceptance.color, 2.5, true),
    polyline(data.factory, factory.color, 2.5),
    dots(data.factory, factory.color, 4.5),
    polyline(data.test, test.color, 2.5),
    dots(data.test, test.color, 4.5),
    polyline(data.adjusted, adjusted.color, 3),
    adjustedRuns,
    labels,
    `<text x="${padding.left}" y="14" font-size="12" font-weight="600" fill="#000000">Presión neta (PSI)</text>`,
    `<text x="${padding.left}" y="${height - 4}" font-size="12" font-weight="600" fill="#000000">Flujo (GPM)</text>`,
    '</svg>',
  ].join('');
}
