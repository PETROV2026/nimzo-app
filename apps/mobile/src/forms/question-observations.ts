import type {
  FormDefinition,
  FormField,
  FormItems,
  FormList,
  FormNode,
  FormSection,
} from '@nimzo/shared';

import { singularOf } from './form-labels.ts';
import {
  type FormValues,
  formSections,
  hasAnswer,
  headNodes,
  hiddenIds,
  hiddenInNodes,
  isEmptyValue,
  isField,
  itemSections,
  rowIdKey,
} from './form-visibility.ts';

const observationsKey = 'question_observations';
const separator = ':';

type Context = { definition: FormDefinition; values: FormValues; visibleOnly: boolean };

type Frame = {
  nodes: FormNode[];
  scope: FormValues;
  hidden: ReadonlySet<string>;
  items?: FormItems;
};

type Branch = {
  rows: unknown[];
  idOf: (row: FormValues) => string | undefined;
  frameOf: (row: FormValues) => Frame;
};

type Located = { field: FormField; value: unknown; name: string[]; key: string[] };

const nothingHidden: ReadonlySet<string> = new Set();

function isRecord(value: unknown): value is FormValues {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function textId(value: unknown) {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function rowsIn(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function flatten(nodes: FormNode[]): FormNode[] {
  return nodes.flatMap((node) => (node.type === 'group' ? flatten(node.children) : [node]));
}

function sectionNodes(sections: { children: FormNode[] }[]) {
  return sections.flatMap((section) => section.children);
}

function topFrame({ definition, values, visibleOnly }: Context): Frame {
  const head = headNodes(definition);
  const sections = visibleOnly ? formSections(definition, values) : definition.sections;
  return {
    nodes: [...head, ...sectionNodes(sections)],
    scope: values,
    hidden: visibleOnly ? hiddenIds(definition, values) : nothingHidden,
    items: definition.items,
  };
}

function itemFrame({ definition, values, visibleOnly }: Context, entry: FormValues): Frame {
  const sections = visibleOnly
    ? itemSections(definition, values, entry)
    : (definition.items?.sections ?? []);
  const nodes = sectionNodes(sections);
  return {
    nodes,
    scope: entry,
    hidden: visibleOnly ? hiddenInNodes(nodes, entry) : nothingHidden,
  };
}

function rowFrame({ visibleOnly }: Context, list: FormList, row: FormValues): Frame {
  return {
    nodes: list.children,
    scope: row,
    hidden: visibleOnly ? hiddenInNodes(list.children, row) : nothingHidden,
  };
}

function nodeById(frame: Frame, id: string) {
  if (frame.hidden.has(id)) return undefined;
  return flatten(frame.nodes).find((node) => 'id' in node && node.id === id);
}

function branchOf(context: Context, frame: Frame, id: string): Branch | undefined {
  const rows = rowsIn(frame.scope[id]);
  if (frame.items && frame.items.id === id) {
    return {
      rows,
      idOf: (entry) => textId(entry.key),
      frameOf: (entry) => itemFrame(context, entry),
    };
  }
  const node = nodeById(frame, id);
  if (node?.type !== 'list') return undefined;
  return {
    rows,
    idOf: (row) => textId(row[rowIdKey]),
    frameOf: (row) => rowFrame(context, node, row),
  };
}

function prefixed(inner: Located | undefined, name: string[], key: string[]) {
  return inner && { ...inner, name: [...name, ...inner.name], key: [...key, ...inner.key] };
}

function byName(context: Context, frame: Frame, parts: string[]): Located | undefined {
  const [id, position, ...rest] = parts;
  if (id === undefined) return undefined;
  if (position === undefined) {
    const node = nodeById(frame, id);
    if (!node || !isField(node)) return undefined;
    return { field: node, value: frame.scope[id], name: [id], key: [id] };
  }
  const branch = branchOf(context, frame, id);
  if (!branch || !/^\d+$/.test(position)) return undefined;
  const row = branch.rows[Number(position)];
  if (!isRecord(row)) return undefined;
  const rowId = branch.idOf(row);
  if (rowId === undefined) return undefined;
  return prefixed(byName(context, branch.frameOf(row), rest), [id, position], [id, rowId]);
}

function byKey(context: Context, frame: Frame, key: string): Located | undefined {
  const cut = key.indexOf(separator);
  if (cut < 0) {
    const node = nodeById(frame, key);
    if (!node || !isField(node)) return undefined;
    return { field: node, value: frame.scope[key], name: [key], key: [key] };
  }
  const id = key.slice(0, cut);
  const rest = key.slice(cut + 1);
  const branch = branchOf(context, frame, id);
  if (!branch) return undefined;
  for (const [index, row] of branch.rows.entries()) {
    if (!isRecord(row)) continue;
    const rowId = branch.idOf(row);
    if (rowId === undefined || !rest.startsWith(`${rowId}${separator}`)) continue;
    const inner = byKey(context, branch.frameOf(row), rest.slice(rowId.length + 1));
    if (inner) return prefixed(inner, [id, String(index)], [id, rowId]);
  }
  return undefined;
}

export function fails(field: FormField, value: unknown) {
  if (field.type === 'check') return isRecord(value) && value.status === 'x';
  if (field.type === 'yes_no') return field.observeOn !== undefined && value === field.observeOn;
  return false;
}

export function opensOnChange(field: FormField, previous: unknown, next: unknown) {
  return !fails(field, previous) && fails(field, next);
}

export function questionKey(name: string, values: FormValues, definition: FormDefinition) {
  const context = { definition, values, visibleOnly: false };
  return byName(context, topFrame(context), name.split('.'))?.key.join(separator);
}

export function questionField(name: string, values: FormValues, definition: FormDefinition) {
  const context = { definition, values, visibleOnly: false };
  return byName(context, topFrame(context), name.split('.'))?.field;
}

export function questionFieldOfKey(key: string, values: FormValues, definition: FormDefinition) {
  const context = { definition, values, visibleOnly: false };
  return byKey(context, topFrame(context), key)?.field;
}

export function questionName(key: string, values: FormValues, definition: FormDefinition) {
  const context = { definition, values, visibleOnly: false };
  return byKey(context, topFrame(context), key)?.name.join('.');
}

export function observedQuestionName(id: string, values: FormValues, definition: FormDefinition) {
  const [root, index] = id.split('.');
  if (root !== observationsKey || index === undefined) return undefined;
  const entry = rowsIn(values[observationsKey])[Number(index)];
  if (!isRecord(entry) || typeof entry.question !== 'string') return undefined;
  return questionName(entry.question, values, definition);
}

export function entriesOf(values: FormValues, key: string) {
  return rowsIn(values[observationsKey]).flatMap((entry, index) =>
    isRecord(entry) && entry.question === key ? [{ index, entry }] : [],
  );
}

export function isBlank(entry: FormValues) {
  return (
    isEmptyValue(entry.observation) &&
    isEmptyValue(entry.classification) &&
    !hasAnswer(entry.photos)
  );
}

export function isIncomplete(entry: FormValues) {
  return !isBlank(entry) && (isEmptyValue(entry.observation) || isEmptyValue(entry.classification));
}

function withIdsIn(nodes: FormNode[], scope: FormValues, newId: () => string): FormValues {
  let result = scope;
  for (const node of flatten(nodes)) {
    if (node.type !== 'list' || !Array.isArray(scope[node.id])) continue;
    const rows = scope[node.id] as unknown[];
    const next = rows.map((row) => {
      if (!isRecord(row)) return row;
      const inner = withIdsIn(node.children, row, newId);
      return textId(inner[rowIdKey]) ? inner : { ...inner, [rowIdKey]: newId() };
    });
    if (next.some((row, index) => row !== rows[index])) result = { ...result, [node.id]: next };
  }
  return result;
}

export function withRowIds(
  definition: FormDefinition,
  values: FormValues,
  newId: () => string,
): FormValues {
  const head = headNodes(definition);
  const result = withIdsIn([...head, ...sectionNodes(definition.sections)], values, newId);
  const items = definition.items;
  if (!items || !Array.isArray(result[items.id])) return result;
  const entries = result[items.id] as unknown[];
  const nodes = sectionNodes(items.sections);
  const next = entries.map((entry) => (isRecord(entry) ? withIdsIn(nodes, entry, newId) : entry));
  if (next.every((entry, index) => entry === entries[index])) return result;
  return { ...result, [items.id]: next };
}

export function observesFailingQuestion(definition: FormDefinition, values: FormValues) {
  const context = { definition, values, visibleOnly: true };
  const frame = topFrame(context);
  return (entry: unknown) => {
    if (!isRecord(entry) || typeof entry.question !== 'string') return false;
    const located = byKey(context, frame, entry.question);
    return located !== undefined && fails(located.field, located.value);
  };
}

export function keepQuestionObservations(
  definition: FormDefinition,
  values: FormValues,
): FormValues {
  const node = definition.questionObservations;
  if (!node || !Array.isArray(values[node.id])) return values;
  const observes = observesFailingQuestion(definition, values);
  return {
    ...values,
    [node.id]: (values[node.id] as unknown[]).filter(
      (entry) => observes(entry) && !isBlank(entry as FormValues),
    ),
  };
}

export function withoutOrphans(definition: FormDefinition, values: FormValues): unknown[] {
  const context = { definition, values, visibleOnly: false };
  const frame = topFrame(context);
  return rowsIn(values[observationsKey]).filter(
    (entry) =>
      isRecord(entry) &&
      typeof entry.question === 'string' &&
      byKey(context, frame, entry.question) !== undefined,
  );
}

const severities = ['noncritical_deficiency', 'critical_deficiency', 'impairment'] as const;

export type Severity = (typeof severities)[number];

export type ObservationsSummary = { count: number; severity?: Severity; incomplete: boolean };

export function summarizeObservations(entries: FormValues[]): ObservationsSummary {
  const filled = entries.filter((entry) => !isBlank(entry));
  const top = Math.max(
    -1,
    ...filled.map((entry) => severities.indexOf(entry.classification as Severity)),
  );
  return {
    count: filled.length,
    severity: top < 0 ? undefined : severities[top],
    incomplete: filled.some(isIncomplete),
  };
}

type Area = { title: string; number?: number; children: FormNode[] };

function numbered(sections: FormSection[]): Area[] {
  return sections.map((section, index) => ({
    title: section.title,
    number: index + 1,
    children: section.children,
  }));
}

function nodeIn(nodes: FormNode[], id: string) {
  return flatten(nodes).find((node) => 'id' in node && node.id === id);
}

function areaCrumbs(area: Area) {
  return area.number ? [`Sección ${area.number}`, area.title] : [area.title];
}

function trailIn(
  areas: Area[],
  scope: FormValues,
  parts: string[],
  items?: FormItems,
): string[] | undefined {
  const [id, position, ...rest] = parts;
  if (id === undefined) return undefined;
  if (position !== undefined && items?.id === id) {
    const entry = rowsIn(scope[id])[Number(position)];
    if (!isRecord(entry)) return undefined;
    const label = `${singularOf(items.addLabel)} ${textId(entry.key) ?? Number(position) + 1}`;
    const inner = trailIn(numbered(items.sections), entry, rest);
    return inner && [label, ...inner];
  }
  const area = areas.find((item) => nodeIn(item.children, id));
  if (!area) return undefined;
  if (position === undefined) return areaCrumbs(area);
  const node = nodeIn(area.children, id);
  const row = rowsIn(scope[id])[Number(position)];
  if (node?.type !== 'list' || !isRecord(row)) return undefined;
  const inner = trailIn([{ title: '', children: node.children }], row, rest);
  return (
    inner && [...areaCrumbs(area), `${singularOf(node.addLabel)} ${Number(position) + 1}`, ...inner]
  );
}

export function questionTrail(name: string, values: FormValues, definition: FormDefinition) {
  const areas: Area[] = [
    { title: 'Datos del reporte', children: definition.report },
    { title: 'Encabezado', children: definition.header ?? [] },
    ...numbered(definition.sections),
  ];
  const trail = trailIn(areas, values, name.split('.'), definition.items) ?? [];
  return trail.filter((crumb) => crumb !== '');
}
