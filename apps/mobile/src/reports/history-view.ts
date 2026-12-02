import type { FormField } from '@nimzo/shared';

import type { HistoryObservation, HistoryVisit } from './observation-history.ts';

export const maxHistoryVisits = 20;

export type SeverityTone = 'neutral' | 'danger' | 'destructive';

const severityTones: Record<string, SeverityTone> = {
  noncritical_deficiency: 'neutral',
  critical_deficiency: 'danger',
  impairment: 'destructive',
};

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' });

type CatalogForm = { code: string; name: string; subtitle: string | null };

export function optionLabel(fields: FormField[], id: string, value: string | undefined) {
  if (value === undefined) return undefined;
  const field = fields.find((item) => item.id === id);
  if (field?.type !== 'choice') return undefined;
  return field.options.find((option) => option.value === value)?.label;
}

export function severityTone(classification: string | undefined): SeverityTone {
  return (classification && severityTones[classification]) || 'neutral';
}

export function historyTitles<T extends CatalogForm>(forms: T[], title: (form: T) => string) {
  const titles = new Map(forms.map((form) => [form.code, title(form)]));
  return (code: string) => titles.get(code) ?? 'Formato';
}

export function historyDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? 'Sin fecha' : dateFormat.format(date);
}

function hasContent(observation: HistoryObservation) {
  return Boolean(
    observation.observation ||
    observation.classification ||
    observation.location ||
    observation.photos.length,
  );
}

export function withContent(visits: HistoryVisit[]) {
  return visits.flatMap((visit) => {
    const observations = visit.observations.filter(hasContent);
    return observations.length ? [{ ...visit, observations }] : [];
  });
}

export function historyCount(visits: HistoryVisit[]) {
  return visits.reduce((total, visit) => total + visit.observations.length, 0);
}

export function recentVisits(visits: HistoryVisit[]) {
  return {
    shown: visits.slice(0, maxHistoryVisits),
    truncated: visits.length > maxHistoryVisits,
  };
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function historySummary(visits: HistoryVisit[]) {
  const observations = historyCount(visits);
  const open = visits.reduce(
    (total, visit) =>
      total + visit.observations.filter((observation) => observation.status === 'open').length,
    0,
  );
  return {
    observations,
    visits: visits.length,
    open,
    text: `${plural(observations, 'observación', 'observaciones')} en ${plural(visits.length, 'visita', 'visitas')}`,
  };
}
