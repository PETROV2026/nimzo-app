import type { FormDefinition, FormField, FormNode } from '@nimzo/shared';

import {
  formSections,
  isField,
  itemSections,
  type FormValues,
} from '../../../../packages/shared/src/form-visibility.ts';
import { fails, questionKey } from '../../../../packages/shared/src/question-observations.ts';

export type DemoNote = {
  observation: string;
  classification: 'noncritical_deficiency' | 'critical_deficiency' | 'impairment';
  photos?: readonly unknown[];
  details?: Readonly<Record<string, string>>;
};

function failingValue(field: FormField): unknown {
  return field.type === 'check' ? { status: 'x' } : 'no';
}

function canFail(field: FormField) {
  return fails(field, failingValue(field));
}

function candidates(nodes: readonly FormNode[], prefix: string): [string, FormField][] {
  return nodes.flatMap((node): [string, FormField][] => {
    if (node.type === 'group') return candidates(node.children, prefix);
    if (isField(node) && canFail(node)) return [[`${prefix}${node.id}`, node]];
    return [];
  });
}

function questionCandidates(definition: FormDefinition, values: FormValues) {
  const observed = candidates(
    formSections(definition, values).flatMap((section) => section.children),
    '',
  );
  const approvals = observed.filter(([, field]) => field.type === 'yes_no');
  const checks = observed.filter(([, field]) => field.type === 'check');
  const items = definition.items;
  const entries =
    items && Array.isArray(values[items.id]) ? (values[items.id] as FormValues[]) : [];
  const itemChecks = entries.flatMap((entry, index) =>
    items
      ? candidates(
          itemSections(definition, values, entry).flatMap((section) => section.children),
          `${items.id}.${index}.`,
        )
      : [],
  );
  return [...approvals, ...checks, ...itemChecks];
}

function withValue(values: FormValues, name: string, value: unknown): FormValues {
  const [id, position, ...rest] = name.split('.');
  if (position === undefined) return { ...values, [id]: value };
  const rows = Array.isArray(values[id]) ? [...(values[id] as FormValues[])] : [];
  rows[Number(position)] = withValue(rows[Number(position)] ?? {}, rest.join('.'), value);
  return { ...values, [id]: rows };
}

export function withDemoQuestionObservations(
  definition: FormDefinition,
  values: FormValues,
  notes: readonly DemoNote[],
): FormValues {
  const node = definition.questionObservations;
  if (!node || notes.length === 0) return values;
  const chosen = questionCandidates(definition, values).slice(0, notes.length);
  let next = values;
  for (const [name, field] of chosen) next = withValue(next, name, failingValue(field));
  const entries = chosen.flatMap(([name], index) => {
    const question = questionKey(name, next, definition);
    if (!question) return [];
    const { observation, classification, photos, details } = notes[index];
    return [{ question, ...details, observation, classification, photos: [...(photos ?? [])] }];
  });
  return { ...next, [node.id]: entries };
}
