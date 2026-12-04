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

export type HistoryEntry = {
  observation: HistoryObservation;
  date: string;
  formTitle: string;
  reportId: string;
};

export type HistoryGroup = {
  status: 'open' | 'closed' | 'none';
  title: string;
  entries: HistoryEntry[];
};

const groupTitles: Record<HistoryGroup['status'], string> = {
  open: 'Siguen abiertas',
  closed: 'Cerradas',
  none: 'Sin estado',
};

function groupOf(observation: HistoryObservation): HistoryGroup['status'] {
  return observation.status === 'open' || observation.status === 'closed'
    ? observation.status
    : 'none';
}

export function historyGroups(visits: HistoryVisit[]): HistoryGroup[] {
  const groups: HistoryGroup[] = (['open', 'closed', 'none'] as const).map((status) => ({
    status,
    title: groupTitles[status],
    entries: [],
  }));
  for (const visit of visits) {
    for (const observation of visit.observations) {
      groups
        .find((group) => group.status === groupOf(observation))
        ?.entries.push({
          observation,
          date: visit.date,
          formTitle: visit.formTitle,
          reportId: visit.reportId,
        });
    }
  }
  return groups.filter((group) => group.entries.length > 0);
}

const dayFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric' });
const monthFormat = new Intl.DateTimeFormat('es-MX', { month: 'short', year: 'numeric' });
const dayOnlyFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'UTC' });

export function historyStamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { day: '–', month: 'Sin fecha' };
  return { day: dayFormat.format(date), month: monthFormat.format(date).replace('.', '') };
}

function dayOnly(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dayOnlyFormat.format(date);
}

function labelOf(fields: FormField[], id: string, fallback: string) {
  return fields.find((field) => field.id === id)?.label ?? fallback;
}

export function historyDetails(fields: FormField[], observation: HistoryObservation) {
  const quote =
    observation.quoteRequired === 'yes'
      ? 'Sí'
      : observation.quoteRequired === 'no'
        ? 'No'
        : undefined;
  const rows: { label: string; value: string | undefined }[] = [
    { label: labelOf(fields, 'system', 'Sistema'), value: observation.system },
    { label: labelOf(fields, 'component', 'Equipo / Componente'), value: observation.component },
    { label: labelOf(fields, 'location', 'Ubicación'), value: observation.location },
    { label: 'Pregunta', value: observation.question },
    { label: labelOf(fields, 'impact', 'Impacto'), value: observation.impact },
    {
      label: labelOf(fields, 'corrective_action', 'Acción correctiva'),
      value: observation.correctiveAction,
    },
    { label: labelOf(fields, 'quote_required', '¿Requiere cotización?'), value: quote },
    {
      label: labelOf(fields, 'closed_on', 'Fecha de cierre'),
      value: observation.closedOn ? dayOnly(observation.closedOn) : undefined,
    },
  ];
  return rows.flatMap((row) => (row.value ? [{ label: row.label, value: row.value }] : []));
}
