import type {
  FormDefinition,
  FormField,
  FormList,
  FormNode,
  FormObservations,
  FormSection,
  FormServiceType,
} from './form-definition.ts';

export type FormValues = Record<string, unknown>;

export type Condition = { field: string; equals: string | boolean | number };

export const serviceTypeKey = 'service_type';
export const customSectionsKey = 'custom_sections';
export const customServiceType = 'custom';
export const rowIdKey = 'row_id';

const fieldTypes = new Set<string>([
  'text',
  'date',
  'time',
  'select',
  'choice',
  'yes_no',
  'check',
  'checkbox',
  'photos',
  'calc',
]);

export function isField(node: FormNode): node is FormField {
  return fieldTypes.has(node.type);
}

export function isCollection(node: FormNode): node is FormList | FormObservations {
  return node.type === 'list' || node.type === 'observations';
}

export function isEmptyValue(value: unknown) {
  if (value === undefined || value === null || value === false) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function hasAnswer(value: unknown): boolean {
  if (isEmptyValue(value)) return false;
  if (Array.isArray(value)) return value.some(hasAnswer);
  if (typeof value === 'object') {
    return Object.entries(value as object).some(
      ([key, item]) => key !== rowIdKey && hasAnswer(item),
    );
  }
  return true;
}

export function isVisible(condition: Condition | undefined, values: FormValues) {
  return !condition || values[condition.field] === condition.equals;
}

function conditionOf(node: FormNode) {
  return 'visibleWhen' in node ? node.visibleWhen : undefined;
}

function hideAll(nodes: FormNode[], hidden: Set<string>) {
  for (const node of nodes) {
    if ('id' in node) hidden.add(node.id);
    if (node.type === 'group' || isCollection(node)) hideAll(node.children, hidden);
  }
}

function walk(nodes: FormNode[], values: FormValues, shown: FormField[], hidden: Set<string>) {
  for (const node of nodes) {
    const condition = conditionOf(node);
    const blocked = condition ? hidden.has(condition.field) : false;
    if (blocked || !isVisible(condition, values)) {
      hideAll([node], hidden);
      continue;
    }
    if (node.type === 'group') walk(node.children, values, shown, hidden);
    else if (isField(node)) shown.push(node);
  }
}

export function enabledSections(
  sections: FormSection[],
  serviceType: FormServiceType | undefined,
  values: FormValues,
) {
  if (!serviceType) return sections;
  const chosen = values[serviceTypeKey];
  if (chosen === customServiceType && serviceType.allowCustom) {
    const custom = values[customSectionsKey];
    const ids = new Set(Array.isArray(custom) ? custom : []);
    return sections.filter((section) => ids.has(section.id));
  }
  const option = serviceType.options.find((item) => item.value === chosen);
  if (!option) return [];
  return sections.filter((section) => option.sections.includes(section.id));
}

export function formSections(definition: FormDefinition, values: FormValues) {
  if (definition.items) return [];
  return enabledSections(definition.sections, definition.serviceType, values);
}

export function itemSections(definition: FormDefinition, values: FormValues, entry: FormValues) {
  if (!definition.items) return [];
  const shared = enabledSections(definition.items.sections, definition.serviceType, values);
  return enabledSections(shared, definition.items.serviceType, entry);
}

export function headNodes(definition: FormDefinition): FormNode[] {
  return [...definition.report, ...(definition.header ?? [])];
}

export function visibility(definition: FormDefinition, values: FormValues) {
  const shown: FormField[] = [];
  const hidden = new Set<string>();
  const enabled = formSections(definition, values);
  const disabled = definition.sections.filter((section) => !enabled.includes(section));
  hideAll(
    disabled.flatMap((section) => section.children),
    hidden,
  );
  walk(
    [...headNodes(definition), ...enabled.flatMap((section) => section.children)],
    values,
    shown,
    hidden,
  );
  return { shown, hidden };
}

export function hiddenInNodes(nodes: FormNode[], values: FormValues) {
  const hidden = new Set<string>();
  walk(nodes, values, [], hidden);
  return hidden;
}

function collectConditions(nodes: FormNode[], fields: Set<string>) {
  for (const node of nodes) {
    const condition = conditionOf(node);
    if (condition) fields.add(condition.field);
    if (node.type === 'group' || isCollection(node)) collectConditions(node.children, fields);
  }
}

export function conditionFieldsOf(nodes: FormNode[]) {
  const fields = new Set<string>();
  collectConditions(nodes, fields);
  return [...fields];
}

export function conditionFields(definition: FormDefinition) {
  return conditionFieldsOf([
    ...headNodes(definition),
    ...definition.sections.flatMap((section) => section.children),
  ]);
}

export function hiddenIds(definition: FormDefinition, values: FormValues) {
  return visibility(definition, values).hidden;
}
