import { type CheckStatus, checkValueSchema } from './field-values.ts';
import { type FormDefinition, type FormNode, observationFields } from './form-definition.ts';
import {
  fieldNumbers,
  type FormValues,
  formSections,
  hiddenInNodes,
  itemSections,
  rowsOf,
} from './form-values.ts';
import { questionPlace } from './question-observations.ts';

export type ReportBlock = { title?: string; nodes: FormNode[] };
export type ReportPart = {
  number?: number;
  title: string;
  blocks: ReportBlock[];
  values: FormValues;
};
export type ReportObservation = {
  where: string;
  classification: string | null;
  text: string;
  row: FormValues;
};
export type ReportSummary = {
  counts: Record<CheckStatus, number>;
  observations: ReportObservation[];
};

const severity = ['impairment', 'critical_deficiency', 'noncritical_deficiency'];

const classificationNames: Record<string, [string, string]> = {
  impairment: ['fuera de servicio', 'fuera de servicio'],
  critical_deficiency: ['deficiencia crítica', 'deficiencias críticas'],
  noncritical_deficiency: ['deficiencia no crítica', 'deficiencias no críticas'],
};

const classificationField = observationFields.find((field) => field.id === 'classification');
const classificationLabels = new Map(
  classificationField?.type === 'choice'
    ? classificationField.options.map((option) => [option.value, option.label] as const)
    : [],
);

function tableRow(value: unknown, rowId: string): FormValues {
  const rows = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const row = rows[rowId];
  return row && typeof row === 'object' ? (row as FormValues) : {};
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function joinList(items: string[]) {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;
}

function rank(classification: string | null) {
  const index = severity.indexOf(classification ?? '');
  return index === -1 ? severity.length : index;
}

export function classificationLabel(classification: string | null) {
  return classification
    ? (classificationLabels.get(classification) ?? classification)
    : 'Sin clasificar';
}

export function reportParts(definition: FormDefinition, values: FormValues): ReportPart[] {
  const parts: ReportPart[] = formSections(definition, values).map((section) => ({
    number: definition.sections.indexOf(section) + 1,
    title: section.title,
    blocks: [{ nodes: section.children }],
    values,
  }));
  const items = definition.items;
  if (items) {
    rowsOf(values[items.id]).forEach((entry, index) => {
      parts.push({
        title: `${items.title} ${String(entry.key ?? index + 1)}`,
        blocks: itemSections(definition, values, entry).map((section) => ({
          title: `${items.sections.indexOf(section) + 1}. ${section.title}`,
          nodes: section.children,
        })),
        values: entry,
      });
    });
  }
  const observations = definition.questionObservations;
  if (observations && rowsOf(values[observations.id]).length > 0) {
    parts.push({ title: 'Observaciones', blocks: [{ nodes: [observations] }], values });
  }
  return parts;
}

export function questionWhere(definition: FormDefinition, values: FormValues, key: unknown) {
  if (typeof key !== 'string') return null;
  const place = questionPlace(key, values, definition);
  if (!place) return null;
  const number = fieldNumbers(definition).get(place.field.id);
  const question = number ? `${number} ${place.field.label}` : place.field.label;
  const items = definition.items;
  return place.entry && items ? `${question} · ${items.title} ${place.entry}` : question;
}

function partName(part: ReportPart) {
  return part.number ? `${part.number}. ${part.title}` : part.title;
}

export function reportSummary(definition: FormDefinition, parts: ReportPart[]): ReportSummary {
  const counts: Record<CheckStatus, number> = { ok: 0, x: 0, na: 0 };
  const observations: ReportObservation[] = [];

  function visit(nodes: FormNode[], values: FormValues, part: ReportPart) {
    const hidden = hiddenInNodes(nodes, values);
    for (const node of nodes) {
      if ('id' in node && hidden.has(node.id)) continue;
      if (node.type === 'check') {
        const check = checkValueSchema.safeParse(values[node.id]);
        if (check.success) counts[check.data.status] += 1;
      } else if (node.type === 'group') {
        visit(node.children, values, part);
      } else if (node.type === 'list') {
        for (const row of rowsOf(values[node.id])) visit(node.children, row, part);
      } else if (node.type === 'table') {
        for (const row of node.rows) visit(node.columns, tableRow(values[node.id], row.id), part);
      } else if (node.type === 'observations') {
        for (const row of rowsOf(values[node.id])) {
          observations.push({
            where: questionWhere(definition, part.values, row.question) ?? partName(part),
            classification: typeof row.classification === 'string' ? row.classification : null,
            text: typeof row.observation === 'string' ? row.observation : '',
            row,
          });
        }
      }
    }
  }

  for (const part of parts) {
    for (const block of part.blocks) visit(block.nodes, part.values, part);
  }
  observations.sort((a, b) => rank(a.classification) - rank(b.classification));
  return { counts, observations };
}

export function summaryHeadline({ counts, observations }: ReportSummary) {
  const count = (value: string) =>
    observations.filter((item) => item.classification === value).length;
  if (count('impairment') > 0) return 'Fuera de servicio';
  const critical = count('critical_deficiency');
  if (critical > 0) {
    return `Opera con ${plural(critical, 'deficiencia crítica', 'deficiencias críticas')}`;
  }
  if (observations.length > 0 || counts.x > 0) return 'Opera con observaciones';
  return 'Opera sin observaciones';
}

export function summaryDetail({ counts, observations }: ReportSummary) {
  const total = counts.ok + counts.x + counts.na;
  const checks = `${plural(total, 'punto revisado', 'puntos revisados')}: ${joinList([
    plural(counts.ok, 'correcto', 'correctos'),
    plural(counts.x, 'incorrecto', 'incorrectos'),
    `${counts.na} no ${counts.na === 1 ? 'aplica' : 'aplican'}`,
  ])}.`;
  if (observations.length === 0) return checks;
  const groups = [...new Set(observations.map((item) => item.classification))].map((value) => {
    const [one, many] = classificationNames[value ?? ''] ?? ['sin clasificar', 'sin clasificar'];
    return plural(observations.filter((item) => item.classification === value).length, one, many);
  });
  return `${checks} ${plural(observations.length, 'observación', 'observaciones')}: ${joinList(groups)}.`;
}
