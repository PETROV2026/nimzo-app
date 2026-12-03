import type { FormDefinition, FormNode } from '@nimzo/shared';

import {
  customSectionsKey,
  type FormValues,
  formSections,
  serviceTypeKey,
} from './form-visibility.ts';
import { observedQuestionName } from './question-observations.ts';

export const leadSectionId = 'service';

export const closingSectionId = 'signatures';

export const commentsSectionId = 'comments';

function holds(nodes: readonly FormNode[], id: string): boolean {
  return nodes.some(
    (node) =>
      ('id' in node && node.id === id) || (node.type === 'group' && holds(node.children, id)),
  );
}

function fieldPage(definition: FormDefinition, values: FormValues, path: string) {
  const root = path.split('.')[0];
  if (root === serviceTypeKey || root === customSectionsKey) return 'service_type';
  if (root === commentsSectionId) return commentsSectionId;
  if (definition.items && root === definition.items.id) return 'items';
  if (holds(definition.report, root)) return 'report';
  if (definition.header && holds(definition.header, root)) return 'header';
  const enabled = formSections(definition, values);
  const sections = [...enabled, ...definition.sections.filter((item) => !enabled.includes(item))];
  return sections.find((section) => holds(section.children, root))?.id;
}

export function pageOfField(definition: FormDefinition, values: FormValues, path: string) {
  const question = observedQuestionName(path, values, definition);
  if (question) return fieldPage(definition, values, question);
  if (definition.questionObservations && path.split('.')[0] === definition.questionObservations.id)
    return undefined;
  return fieldPage(definition, values, path);
}

export type ReviewFocus = { page: string; field?: string; question?: string };

type ReviewInput = {
  definition: FormDefinition;
  values: FormValues;
  missing: readonly string[];
  leadMissing: boolean;
  closingMissing: boolean;
};

export function reviewFocus({
  definition,
  values,
  missing,
  leadMissing,
  closingMissing,
}: ReviewInput): ReviewFocus | undefined {
  if (leadMissing) return { page: leadSectionId };
  const first = missing[0];
  if (first !== undefined) {
    const question = observedQuestionName(first, values, definition);
    const field = question ?? first;
    const page = fieldPage(definition, values, field);
    if (page) return question ? { page, field, question } : { page, field };
  }
  if (closingMissing) return { page: closingSectionId };
  return undefined;
}

export function adjacentTargets<T extends { id: string }>(targets: readonly T[], active: string) {
  const index = targets.findIndex((target) => target.id === active);
  return {
    index,
    previous: index > 0 ? targets[index - 1] : undefined,
    next: index >= 0 ? targets[index + 1] : undefined,
  };
}

export function currentTarget(
  ids: readonly string[],
  selected: string,
  previousIds: readonly string[],
) {
  if (ids.includes(selected)) return selected;
  const index = previousIds.indexOf(selected);
  if (index >= 0) {
    const earlier = previousIds
      .slice(0, index)
      .reverse()
      .find((id) => ids.includes(id));
    if (earlier) return earlier;
    const later = previousIds.slice(index + 1).find((id) => ids.includes(id));
    if (later) return later;
  }
  return ids[0];
}
