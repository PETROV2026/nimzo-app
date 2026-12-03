import type { FormValues } from './form-values.ts';
import { e } from './html.ts';
import {
  type ChartPoint,
  type PumpChartData,
  pumpChartData,
  type PumpVerdict,
  type RunResult,
} from './pump-chart.ts';

const width = 640;
const height = 380;
const pad = { left: 56, right: 16, top: 28, bottom: 100 };
const plot = { width: width - pad.left - pad.right, height: height - pad.top - pad.bottom };

type Series = {
  key: 'test' | 'adjusted' | 'factory' | 'acceptance';
  label: string;
  color: string;
  dashed?: boolean;
};

const test: Series = { key: 'test', label: 'Desempeño en prueba', color: '#d97706' };
const adjusted: Series = { key: 'adjusted', label: 'Ajuste de velocidad', color: '#17807a' };
const factory: Series = { key: 'factory', label: 'Datos de fábrica', color: '#1a1a1a' };
const acceptance: Series = {
  key: 'acceptance',
  label: 'Aceptación NFPA 25 (−5 %)',
  color: '#c2452d',
  dashed: true,
};
const series = [test, adjusted, factory, acceptance];

const failColor = '#8f1d1d';

const columns: [string, string][] = [
  ['Corrida', ''],
  ['Flujo', 'GPM'],
  ['Flujo ajustado', 'GPM'],
  ['Neta', 'PSI'],
  ['Presión ajustada', 'PSI'],
  ['Mínimo', 'PSI'],
  ['Resultado', ''],
];

const verdicts: Record<PumpVerdict, { chip: string; label: string; detail: string }> = {
  acceptable: {
    chip: 'ok',
    label: 'Aceptable',
    detail: 'Todas las corridas cumplen con el 95 % de la curva de fábrica.',
  },
  not_acceptable: {
    chip: 'x',
    label: 'No aceptable',
    detail: 'Al menos una corrida queda debajo del 95 % de la curva de fábrica.',
  },
};

const number = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });
const format = (value?: number) => (value === undefined ? '—' : number.format(value));
const round = (value: number) => Math.round(value * 10) / 10;
const dash = (dashed?: boolean) => (dashed ? ' stroke-dasharray="8 6"' : '');
const ticks = (max: number, step: number) =>
  Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) => i * step);
const text = (x: number, y: number, content: string, attrs = '') =>
  `<text x="${x}" y="${y}"${attrs}>${e(content)}</text>`;

function scale({ maxX, maxY }: PumpChartData['axes']) {
  return {
    x: (value: number) => round(pad.left + (value / maxX) * plot.width),
    y: (value: number) => round(pad.top + (1 - value / maxY) * plot.height),
  };
}

type Scale = ReturnType<typeof scale>;

function gridSvg({ maxX, xStep, maxY, yStep }: PumpChartData['axes'], s: Scale) {
  const xs = ticks(maxX, xStep);
  const ys = ticks(maxY, yStep);
  const lines = [
    ...xs.map((x) => `<line x1="${s.x(x)}" y1="${s.y(0)}" x2="${s.x(x)}" y2="${s.y(maxY)}"/>`),
    ...ys.map((y) => `<line x1="${s.x(0)}" y1="${s.y(y)}" x2="${s.x(maxX)}" y2="${s.y(y)}"/>`),
  ];
  const labels = [
    ...xs.map((x) => text(s.x(x), s.y(0) + 16, format(x), ' text-anchor="middle"')),
    ...ys.map((y) => text(s.x(0) - 8, s.y(y) + 4, format(y), ' text-anchor="end"')),
  ];
  const axes = `<polyline points="${s.x(0)},${s.y(maxY)} ${s.x(0)},${s.y(0)} ${s.x(maxX)},${s.y(0)}" fill="none" stroke="#555" stroke-width="1.5"/>`;
  const titles =
    text(pad.left, 16, 'Presión neta (PSI)', ' font-weight="600"') +
    text(s.x(maxX / 2), s.y(0) + 36, 'Flujo (GPM)', ' font-weight="600" text-anchor="middle"');
  return `<g stroke="#e3e3e3">${lines.join('')}</g>${axes}<g fill="#555">${labels.join('')}</g>${titles}`;
}

function lineSvg(points: ChartPoint[], { color, dashed }: Series, s: Scale) {
  if (points.length === 0) return '';
  const path = points.map((point) => `${s.x(point.x)},${s.y(point.y)}`).join(' ');
  return `<polyline points="${path}" fill="none" stroke="${color}" stroke-width="2.5"${dash(dashed)}/>`;
}

const dot = (s: Scale, point: ChartPoint, r: number, color: string) =>
  `<circle cx="${s.x(point.x)}" cy="${s.y(point.y)}" r="${r}" fill="${color}"/>`;

function seriesSvg(data: PumpChartData, s: Scale) {
  const lines = [...series].reverse().map((item) => lineSvg(data[item.key], item, s));
  const dots = [
    ...data.factory.map((point) => dot(s, point, 4, factory.color)),
    ...data.test.map((point) => dot(s, point, 4, test.color)),
    ...data.runs.map((run) =>
      dot(
        s,
        { x: run.adjustedFlow, y: run.adjusted },
        5.5,
        run.passed === false ? failColor : adjusted.color,
      ),
    ),
  ];
  return lines.join('') + dots.join('');
}

function legendSvg() {
  return series
    .map(({ label, color, dashed }, index) => {
      const x = pad.left + (index % 2) * 280;
      const y = height - 34 + Math.floor(index / 2) * 20;
      return `<line x1="${x}" y1="${y}" x2="${x + 28}" y2="${y}" stroke="${color}" stroke-width="3"${dash(dashed)}/>${text(x + 36, y + 4, label)}`;
    })
    .join('');
}

function chartSvg(data: PumpChartData) {
  const s = scale(data.axes);
  const label = `Curva de desempeño, flujo contra presión, con ${data.runs.length} corridas`;
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${e(label)}" font-size="11" fill="#1a1a1a">${gridSvg(data.axes, s)}${seriesSvg(data, s)}${legendSvg()}</svg>`;
}

function resultChip(run: RunResult) {
  if (run.passed === undefined) return '<span class="muted">Sin datos de placa</span>';
  return run.passed
    ? '<span class="chip ok">Cumple</span>'
    : '<span class="chip x">No cumple</span>';
}

function runsTable(runs: RunResult[]) {
  const head = columns
    .map(([label, unit]) => `<th>${e(label)}${unit ? `<small>${e(unit)}</small>` : ''}</th>`)
    .join('');
  const rows = runs.map((run) => {
    const cells = [run.flow, run.adjustedFlow, run.net, run.adjusted, run.minimum]
      .map((value) => `<td>${e(format(value))}</td>`)
      .join('');
    return `<tr><th scope="row">${e(run.label)}</th>${cells}<td>${resultChip(run)}</td></tr>`;
  });
  return `<table class="grid runs"><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function verdictHtml(verdict?: PumpVerdict) {
  if (!verdict) return '';
  const { chip, label, detail } = verdicts[verdict];
  return `<p class="verdict">${e(detail)}<span class="chip ${chip}">${e(label)}</span></p>`;
}

export function pumpChartHtml(values: FormValues) {
  const data = pumpChartData(values);
  if (!data) return '';
  const table = data.runs.length ? runsTable(data.runs) : '';
  return `<div class="chart"><h4>Gráfica de desempeño de sistema de bombeo</h4>${chartSvg(data)}</div>${table}${verdictHtml(data.verdict)}`;
}
