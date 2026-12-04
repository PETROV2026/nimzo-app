import type { FormDefinition } from '@nimzo/shared';

import { questionFieldOfKey } from '../../../../packages/shared/src/question-observations.ts';
import type { LocalReport } from './reports-db.ts';

export type HistoryObservation = {
  source: 'report' | 'question' | 'legacy';
  system?: string;
  component?: string;
  location?: string;
  classification?: string;
  status?: string;
  closedOn?: string;
  quoteRequired?: string;
  observation?: string;
  impact?: string;
  correctiveAction?: string;
  question?: string;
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

function rowsOf(value: unknown) {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function defined(values: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
}

function details(row: Record_) {
  return defined({
    system: text(row.system),
    component: text(row.component),
    location: text(row.location),
    classification: text(row.classification),
    status: text(row.status),
    closedOn: text(row.closed_on),
    quoteRequired: text(row.quote_required),
    observation: text(row.observation),
    impact: text(row.impact),
    correctiveAction: text(row.corrective_action),
  });
}

function visitObservations(answers: Record_, definition: FormDefinition) {
  const report = rowsOf(answers.client_observations).map((row): HistoryObservation => ({
    source: 'report',
    ...details(row),
    photos: photoUris(row.photos),
  }));
  const questions = rowsOf(answers.question_observations).map((row): HistoryObservation => {
    const question =
      typeof row.question === 'string'
        ? questionFieldOfKey(row.question, answers, definition)?.label
        : undefined;
    return {
      source: 'question',
      ...details(row),
      ...(question ? { question } : {}),
      photos: photoUris(row.photos),
    };
  });
  const legacy = rowsOf(answers.service_observations).map((row): HistoryObservation => ({
    source: 'legacy',
    ...defined({ classification: text(row.classification), observation: text(row.observation) }),
    photos: photoUris(row.photos),
  }));
  return [...report, ...questions, ...legacy];
}

export function observationHistory(
  reports: LocalReport[],
  currentReportId: string | null,
  definitionFor: (code: string) => FormDefinition | null | undefined,
  titleFor: (code: string) => string,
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
      formTitle: titleFor(report.formCode),
      observations,
    });
  }
  return visits.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
