import type { FormDefinition } from '@nimzo/shared';

import type { LocalReport } from './reports-db.ts';

export type HistoryObservation = {
  source: 'report' | 'question' | 'legacy';
  classification?: string;
  observation?: string;
  question?: string;
  status?: string;
  location?: string;
  photos: string[];
};

export type HistoryVisit = {
  reportId: string;
  date: string;
  formTitle: string;
  observations: HistoryObservation[];
};

type Record_ = Record<string, unknown>;

function isRecord(value: unknown): value is Record_ {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function photoUris(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((photo) =>
    isRecord(photo) && typeof photo.uri === 'string' ? [photo.uri] : [],
  );
}

function findLabel(node: unknown, id: string): string | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findLabel(child, id);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isRecord(node)) return undefined;
  if (node.id === id && typeof node.label === 'string') return node.label;
  for (const key of ['report', 'header', 'sections', 'children', 'items']) {
    const found = findLabel(node[key], id);
    if (found !== undefined) return found;
  }
  return undefined;
}

export function questionLabel(definition: FormDefinition, key: string) {
  const id = key.slice(key.lastIndexOf(':') + 1);
  return findLabel(definition, id);
}

function rowsOf(value: unknown) {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function visitObservations(answers: Record_, definition: FormDefinition) {
  const report = rowsOf(answers.client_observations).map((row): HistoryObservation => ({
    source: 'report',
    classification: text(row.classification),
    observation: text(row.observation),
    status: text(row.status),
    location: text(row.location),
    photos: photoUris(row.photos),
  }));
  const questions = rowsOf(answers.question_observations).map((row): HistoryObservation => ({
    source: 'question',
    classification: text(row.classification),
    observation: text(row.observation),
    question:
      typeof row.question === 'string' ? questionLabel(definition, row.question) : undefined,
    photos: photoUris(row.photos),
  }));
  const legacy = rowsOf(answers.service_observations).map((row): HistoryObservation => ({
    source: 'legacy',
    classification: text(row.classification),
    observation: text(row.observation),
    photos: photoUris(row.photos),
  }));
  return [...report, ...questions, ...legacy];
}

export function observationHistory(
  reports: LocalReport[],
  currentReportId: string | null,
  definitionFor: (code: string) => FormDefinition | undefined,
  titleFor: (code: string) => string | undefined = () => undefined,
): HistoryVisit[] {
  const visits: HistoryVisit[] = [];
  for (const report of reports) {
    if (!isRecord(report) || report.id === currentReportId) continue;
    if (!isRecord(report.answers)) continue;
    const definition = definitionFor(report.formCode);
    if (!definition) continue;
    const observations = visitObservations(report.answers, definition);
    if (observations.length === 0) continue;
    visits.push({
      reportId: report.id,
      date: report.startedAt,
      formTitle: titleFor(report.formCode) ?? report.formCode,
      observations,
    });
  }
  return visits.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
