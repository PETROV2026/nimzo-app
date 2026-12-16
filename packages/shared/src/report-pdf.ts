import {
  cellValue,
  checkStatusLabels,
  columnTitle,
  describeAnswer,
  fieldUnit,
} from './answer-format.ts';
import type { Tables } from './database.types.ts';
import {
  type FormChart,
  type FormDefinition,
  type FormField,
  type FormList,
  type FormNode,
  type FormObservations,
  type FormTable,
  observationFields,
} from './form-definition.ts';
import {
  calcValue,
  fieldNumbers,
  fieldsOf,
  type FormValues,
  hiddenInNodes,
  isEmptyValue,
  isField,
  rowsOf,
  serviceTypeText,
} from './form-values.ts';
import {
  classificationLabel,
  questionWhere,
  type ReportPart,
  type ReportSummary,
  reportParts,
  reportSummary,
  summaryDetail,
  summaryHeadline,
} from './report-outline.ts';
import { pumpChartData } from './pump-chart.ts';
import {
  pumpChartSeries,
  pumpChartSvg,
  pumpRunCells,
  pumpRunColumns,
  pumpVerdictText,
} from './pump-chart-svg.ts';
import { reportPdfStyles } from './report-pdf-styles.ts';

export type ReportPdfSnapshot = {
  client?: Partial<Tables<'clients'>>;
  branch?: Partial<Tables<'branches'>>;
  system?: Partial<Tables<'systems'>> | null;
};

export type ReportPdfImages = {
  logo: string | null;
  supervisorSignature: string | null;
  technicianSignature: string | null;
  photos: Record<string, string>;
};

export type ReportPdfInput = {
  definition: FormDefinition;
  answers: FormValues;
  folio: string;
  formName: string;
  formSubtitle: string | null;
  signedAt: string;
  snapshot: ReportPdfSnapshot;
  technician: { name: string; phone: string | null; email: string | null };
  supervisorName: string;
  editedAfterSigning?: boolean;
  images: ReportPdfImages;
};

type Context = {
  definition: FormDefinition;
  images: ReportPdfImages;
  root: FormValues;
  numbers: Map<string, string>;
  legendShown: boolean;
};

const stampFormat = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const longDate = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' });

const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function e(text: string) {
  return text.replace(/[&<>"']/g, (char) => htmlEntities[char] ?? char);
}

function cssString(text: string) {
  return `"${text.replace(/[\\"]/g, '\\$&').replace(/[<\n]/g, ' ')}"`;
}

export function reportFolder(report: { id: string; technician_id: string }) {
  return `${report.technician_id}/${report.id}/`;
}

export function photoPath(photo: unknown, folder = ''): string | null {
  if (!photo || typeof photo !== 'object' || !('path' in photo)) return null;
  const { path } = photo;
  return typeof path === 'string' && path.startsWith(folder) ? path : null;
}

export function reportPhotoPaths(answers: unknown, folder: string): string[] {
  const paths = new Set<string>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') {
      if ('takenAt' in value) {
        const path = photoPath(value, folder);
        if (path) paths.add(path);
      } else Object.values(value).forEach(visit);
    }
  };
  visit(answers);
  return [...paths];
}

function answerHtml(field: FormField, value: unknown, showUnit = true) {
  const answer = describeAnswer(field, value, showUnit);
  switch (answer.kind) {
    case 'empty':
      return '<span class="muted">Sin respuesta</span>';
    case 'text':
      return e(answer.text);
    case 'yes_no':
      return `<span class="chip">${answer.text}</span>`;
    case 'status':
      return `${answer.measured ? `<span class="measure">${e(answer.measured)}</span>` : ''}<span class="chip ${answer.status}">${checkStatusLabels[answer.status]}</span>`;
  }
}

function photoCaption(photo: unknown, index: number) {
  const { takenAt, latitude, longitude } = (photo ?? {}) as Record<string, unknown>;
  const parts = [`Foto ${index + 1}`];
  if (typeof takenAt === 'string') parts.push(stampFormat.format(new Date(takenAt)));
  if (typeof latitude === 'number' && typeof longitude === 'number') {
    parts.push(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
  }
  return parts.join(' · ');
}

function photosHtml(value: unknown, images: Record<string, string>) {
  const photos = rowsOf(value);
  if (photos.length === 0) return '';
  const figures = photos.map((photo, index) => {
    const path = photoPath(photo);
    const src = path ? images[path] : undefined;
    const image = src
      ? `<img src="${e(src)}" alt="">`
      : '<div class="photo-missing">Foto pendiente de subir</div>';
    return `<figure>${image}<figcaption>${e(photoCaption(photo, index))}</figcaption></figure>`;
  });
  return `<div class="photos">${figures.join('')}</div>`;
}

function checksHtml(fields: FormField[], values: FormValues, ctx: Context) {
  const rows = fields.map((field) => {
    const value = values[field.id];
    const failed = (value as { status?: unknown } | undefined)?.status === 'x';
    const classes = [failed ? 'fail' : '', field.highlight ? 'strong' : ''].join(' ').trim();
    return `<tr class="${classes}"><td class="num">${ctx.numbers.get(field.id) ?? ''}</td><td>${e(field.label)}</td><td class="result-cell">${answerHtml(field, value)}</td></tr>`;
  });
  return `<table class="checks"><thead><tr><th class="num">Núm.</th><th>Actividad</th><th class="result-cell">Resultado</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function factsHtml(fields: FormField[], values: FormValues, ctx: Context) {
  const facts = fields.map((field) => {
    const value =
      field.type === 'calc' ? calcValue(field.expression, values, ctx.root) : values[field.id];
    const wide = field.type === 'text' && field.multiline ? ' wide' : '';
    return `<div class="fact${wide}"><dt>${e(field.label)}</dt><dd>${answerHtml(field, value)}</dd></div>`;
  });
  return `<dl class="facts">${facts.join('')}</dl>`;
}

function headerCells(columns: FormField[]) {
  return columns
    .map((column) => `<th>${e(columnTitle(column.label, fieldUnit(column)))}</th>`)
    .join('');
}

function cellHtml(field: FormField, value: unknown) {
  return isEmptyValue(value) ? '<span class="muted">—</span>' : answerHtml(field, value, false);
}

function gridClass(columns: number) {
  return columns > 8 ? 'grid dense' : 'grid';
}

function tableHtml(table: FormTable, values: FormValues) {
  const rows = (values[table.id] ?? {}) as Record<string, FormValues | undefined>;
  const body = table.rows.map((row) => {
    const rowValues = rows[row.id] ?? {};
    const cells = table.columns.map(
      (column) => `<td>${cellHtml(column, cellValue(column, rowValues, values))}</td>`,
    );
    return `<tr><th scope="row">${e(row.label)}</th>${cells.join('')}</tr>`;
  });
  const title = table.label ? `<h4>${e(table.label)}</h4>` : '';
  return `${title}<table class="${gridClass(table.columns.length)}"><thead><tr><th>${e(table.rowHeader ?? '')}</th>${headerCells(table.columns)}</tr></thead><tbody>${body.join('')}</tbody></table>`;
}

function listHtml(list: FormList, values: FormValues) {
  const columns = fieldsOf(list.children);
  const rows = rowsOf(values[list.id]);
  const body = rows.length
    ? rows.map((row, index) => {
        const hidden = hiddenInNodes(list.children, row);
        const cells = columns.map((column) =>
          hidden.has(column.id)
            ? '<td>—</td>'
            : `<td>${cellHtml(column, cellValue(column, row, values))}</td>`,
        );
        return `<tr><td>${index + 1}</td>${cells.join('')}</tr>`;
      })
    : [`<tr><td colspan="${columns.length + 1}" class="muted">Sin registros</td></tr>`];
  return `<h4>${e(list.label)}</h4><table class="${gridClass(columns.length)}"><thead><tr><th>#</th>${headerCells(columns)}</tr></thead><tbody>${body.join('')}</tbody></table>`;
}

function legendHtml() {
  const field = observationFields.find((item) => item.id === 'classification');
  const options = field?.type === 'choice' ? field.options : [];
  const rows = options.map(
    (option) =>
      `<div class="legend-row"><span><span class="chip ${option.value}">${e(option.label)}</span></span><span>${e(option.description ?? '')}</span></div>`,
  );
  return `<div class="legend-box"><h4>Cómo leer las observaciones</h4>${rows.join('')}<p class="note">Clasificación basada en la norma NFPA 25.</p></div>`;
}

function observationsHtml(node: FormObservations, values: FormValues, ctx: Context) {
  const rows = rowsOf(values[node.id]);
  if (rows.length === 0) return '<p class="muted">Sin observaciones</p>';
  const detailFields = node.children.filter(
    (field) => !['observation', 'classification', 'photos'].includes(field.id),
  );
  const items = rows.map((row, index) => {
    const hidden = hiddenInNodes(node.children, row);
    const classification = typeof row.classification === 'string' ? row.classification : null;
    const chip = classification
      ? `<span class="chip ${e(classification)}">${e(classificationLabel(classification))}</span>`
      : '';
    const where = questionWhere(ctx.definition, ctx.root, row.question);
    const place = where ? `<p class="observation-where">${e(where)}</p>` : '';
    const text = typeof row.observation === 'string' ? `<p>${e(row.observation)}</p>` : '';
    const details = detailFields.filter(
      (field) => !hidden.has(field.id) && !isEmptyValue(row[field.id]),
    );
    return `<div class="observation"><div class="observation-head"><strong>Observación ${index + 1}</strong>${chip}</div>${place}${text}${details.length ? factsHtml(details, row, ctx) : ''}${photosHtml(row.photos, ctx.images.photos)}</div>`;
  });
  const legend = ctx.legendShown ? '' : legendHtml();
  ctx.legendShown = true;
  return items.join('') + legend;
}

const minimumColumn = pumpRunColumns.indexOf('Mínimo (PSI)');

function chartHtml(node: FormChart, ctx: Context) {
  const data = pumpChartData(ctx.root);
  const title = `<h4>${e(node.label)}</h4>`;
  if (!data) return `${title}<p class="muted">Sin datos para la gráfica</p>`;
  const legend = Object.values(pumpChartSeries)
    .map(
      (item) =>
        `<span class="chart-key"><span class="chart-line${item.dashed ? ' dashed' : ''}" style="border-color: ${item.color}"></span>${e(item.label)}</span>`,
    )
    .join('');
  const head = pumpRunColumns.map((column) => `<th>${e(column)}</th>`).join('');
  const rows = data.runs
    .map(
      (run) =>
        `<tr>${pumpRunCells(run)
          .map(
            (cell, index) =>
              `<td${index === minimumColumn ? ' class="minimum"' : ''}>${e(cell)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  const runs = rows
    ? `<table class="grid"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="muted">Sin corridas registradas</p>';
  const verdict = data.verdict
    ? `<p class="verdict ${data.verdict}">${e(pumpVerdictText(data.verdict))}</p>`
    : '';
  return `<div class="chart-block">${title}<div class="chart">${pumpChartSvg(data)}</div><div class="chart-legend">${legend}</div></div>${runs}${verdict}`;
}

function blockHtml(node: FormNode, values: FormValues, ctx: Context): string {
  switch (node.type) {
    case 'photos':
      return `<h4>${e(node.label)}</h4>${photosHtml(values[node.id], ctx.images.photos) || '<p class="muted">Sin fotos</p>'}`;
    case 'group':
      return `<div class="group">${node.label ? `<h4>${e(node.label)}</h4>` : ''}${nodesHtml(node.children, values, ctx)}</div>`;
    case 'table':
      return tableHtml(node, values);
    case 'list':
      return listHtml(node, values);
    case 'observations':
      return observationsHtml(node, values, ctx);
    case 'chart':
      return chartHtml(node, ctx);
    default:
      return '';
  }
}

function nodesHtml(nodes: FormNode[], values: FormValues, ctx: Context): string {
  const hidden = hiddenInNodes(nodes, values);
  const chunks: string[] = [];
  let checks: FormField[] = [];
  let facts: FormField[] = [];
  const flush = () => {
    if (checks.length) chunks.push(checksHtml(checks, values, ctx));
    if (facts.length) chunks.push(factsHtml(facts, values, ctx));
    checks = [];
    facts = [];
  };
  for (const node of nodes) {
    if ('id' in node && hidden.has(node.id)) continue;
    if (node.type === 'check' || node.type === 'yes_no') {
      if (facts.length) flush();
      checks.push(node);
    } else if (isField(node) && node.type !== 'photos') {
      if (checks.length) flush();
      facts.push(node);
    } else {
      flush();
      chunks.push(blockHtml(node, values, ctx));
    }
  }
  flush();
  return chunks.join('');
}

function partHtml(part: ReportPart, ctx: Context) {
  const body = part.blocks
    .map(
      (block) =>
        `${block.title ? `<h3>${e(block.title)}</h3>` : ''}${nodesHtml(block.nodes, part.values, ctx)}`,
    )
    .join('');
  const number = part.number ? `<span class="part-number">${part.number}</span>` : '';
  return `<section class="part"><header class="part-head">${number}<h2>${e(part.title)}</h2></header>${itemServiceTypeHtml(part, ctx)}${body}</section>`;
}

function infoCard(title: string, rows: [string, string | null | undefined][]) {
  const shown = rows.filter((row): row is [string, string] => Boolean(row[1]));
  if (shown.length === 0) return '';
  const pairs = shown.map(([label, value]) => `<dt>${e(label)}</dt><dd>${e(value)}</dd>`);
  return `<div class="card"><h3>${e(title)}</h3><dl class="pairs">${pairs.join('')}</dl></div>`;
}

function contactOf(
  item: { contact_name?: string | null; contact_phone?: string | null } | undefined,
) {
  return [item?.contact_name, item?.contact_phone].filter(Boolean).join(', ');
}

function resultHtml(summary: ReportSummary) {
  const { counts, observations } = summary;
  const total = counts.ok + counts.x + counts.na;
  if (total === 0 && observations.length === 0) return '';
  const tallies = total
    ? `<div class="tally ok"><b>${counts.ok}</b><span>OK</span></div><div class="tally x"><b>${counts.x}</b><span>X</span></div><div class="tally na"><b>${counts.na}</b><span>N/A</span></div>`
    : '';
  return `<div class="result"><div class="result-text"><span class="eyebrow">Resultado del servicio</span><strong>${e(summaryHeadline(summary))}</strong><p>${e(summaryDetail(summary))}</p></div>${tallies}</div>`;
}

function attentionHtml(summary: ReportSummary) {
  if (summary.observations.length === 0) return '';
  const rows = summary.observations.map(
    (item) =>
      `<div class="attention-row"><span><span class="chip ${e(item.classification ?? '')}">${e(classificationLabel(item.classification))}</span></span><p>${e(item.text || 'Sin descripción')}</p><span class="where">${e(item.where)}</span></div>`,
  );
  return `<div class="attention"><h3>Qué requiere atención</h3>${rows.join('')}</div>`;
}

function serviceTypeFact(label: string, text: string | null) {
  return text
    ? `<dl class="facts"><div class="fact"><dt>${e(label)}</dt><dd>${e(text)}</dd></div></dl>`
    : '';
}

function serviceTypeHtml({ definition, answers }: ReportPdfInput) {
  const type = definition.serviceType;
  if (!type) return '';
  const sections = definition.items?.sections ?? definition.sections;
  return serviceTypeFact(type.label, serviceTypeText(type, sections, answers));
}

function itemServiceTypeHtml(part: ReportPart, ctx: Context) {
  const items = ctx.definition.items;
  const type = items?.serviceType;
  if (!items || !type || part.values === ctx.root) return '';
  return serviceTypeFact(type.label, serviceTypeText(type, items.sections, part.values));
}

function coverHtml(input: ReportPdfInput, summary: ReportSummary, ctx: Context) {
  const { client, branch, system } = input.snapshot;
  const contact = [input.technician.phone, input.technician.email].filter(Boolean).join(', ');
  const who = `<div class="who"><strong>${e(input.technician.name)}</strong><span>${e(contact)}</span></div>`;
  const folio = `<div class="folio"><span>Reporte de servicio</span><strong>Folio ${e(input.folio)}</strong></div>`;
  const brand = input.images.logo
    ? `<div class="brand-top"><div class="brand-logo"><img src="${e(input.images.logo)}" alt="Logotipo"></div>${folio}</div>${who}`
    : `<div class="brand-top">${who}${folio}</div>`;
  const address = [branch?.address, branch?.city, branch?.state].filter(Boolean).join(', ');
  const head = [...input.definition.report, ...(input.definition.header ?? [])];
  return `
    <header class="brand">${brand}</header>
    <h1>${e(input.formName)}</h1>
    ${input.formSubtitle ? `<p class="subtitle">${e(input.formSubtitle)}</p>` : ''}
    ${resultHtml(summary)}
    <div class="cards">
      ${infoCard('Cliente', [
        ['Empresa', client?.name],
        ['RFC', client?.tax_id],
        ['Contacto', contactOf(client)],
        ['Correo', client?.contact_email],
      ])}
      ${infoCard('Sucursal', [
        ['Nombre', branch?.name],
        ['Dirección', address],
        ['Contacto', contactOf(branch)],
      ])}
      ${
        system
          ? infoCard('Sistema', [
              ['Nombre', system.name],
              ['Ubicación', system.location],
            ])
          : ''
      }
    <div class="card service"><h3>Servicio</h3>${nodesHtml(head, input.answers, ctx)}${serviceTypeHtml(input)}</div>
    </div>
    ${attentionHtml(summary)}`;
}

function signaturesHtml(input: ReportPdfInput) {
  const card = (role: string, name: string, src: string | null) =>
    `<div class="signature"><span class="role">${role}</span><div class="ink">${src ? `<img src="${e(src)}" alt="Firma de ${e(name)}">` : ''}</div><strong>${e(name)}</strong></div>`;
  return `<section class="signatures"><h2 class="plain">Firmas</h2><p class="lead">Con su firma, el supervisor/cliente confirma que el técnico realizó el servicio descrito en este reporte.</p>${input.editedAfterSigning ? '<p class="edited">Este reporte se modificó después de que firmó el supervisor/cliente.</p>' : ''}<div class="signature-grid">${card('Recibió · Supervisor/Cliente', input.supervisorName, input.images.supervisorSignature)}${card('Realizó · Técnico', input.technician.name, input.images.technicianSignature)}</div></section>`;
}

function pageCss(input: ReportPdfInput) {
  const form = input.formSubtitle ? `${input.formName} · ${input.formSubtitle}` : input.formName;
  const service = `Servicio del ${longDate.format(new Date(input.signedAt))}`;
  return `@page {
    @top-left { content: ${cssString(form)}; }
    @top-center { content: ${cssString(input.snapshot.client?.name ?? '')}; }
    @top-right { content: ${cssString(`Folio ${input.folio}`)}; }
    @bottom-left { content: ${cssString(service)}; }
  }`;
}

export function reportPdfHtml(input: ReportPdfInput) {
  const parts = reportParts(input.definition, input.answers);
  const summary = reportSummary(input.definition, parts);
  const ctx: Context = {
    definition: input.definition,
    images: input.images,
    root: input.answers,
    numbers: fieldNumbers(input.definition),
    legendShown: false,
  };
  const cover = coverHtml(input, summary, ctx);
  const { ok, x, na } = summary.counts;
  const legend =
    ok + x + na > 0
      ? `<div class="parts-legend"><span class="chip ok">OK</span>Correcto<span class="chip x">X</span>Incorrecto<span class="chip na">N/A</span>No aplica</div>`
      : '';
  const body = parts.map((part) => partHtml(part, ctx)).join('');
  const comments =
    typeof input.answers.comments === 'string' && input.answers.comments.trim()
      ? `<section class="comments"><h2 class="plain">${e(input.definition.commentsLabel)}</h2><p>${e(input.answers.comments)}</p></section>`
      : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Folio ${e(input.folio)}</title><style>${reportPdfStyles}${pageCss(input)}</style></head><body>${cover}${legend}${body}${comments}${signaturesHtml(input)}</body></html>`;
}
