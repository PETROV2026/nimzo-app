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

export type HistoryStatus = 'open' | 'closed' | 'not_applicable' | 'none';

const historyStatuses: HistoryStatus[] = ['open', 'closed', 'not_applicable', 'none'];

export type HistoryGroup = {
  status: HistoryStatus;
  title: string;
  entries: HistoryEntry[];
};

const groupTitles: Record<HistoryStatus, string> = {
  open: 'Siguen abiertas',
  closed: 'Cerradas',
  not_applicable: 'No aplica',
  none: 'Sin estado',
};

function groupOf(observation: HistoryObservation): HistoryStatus {
  return (
    historyStatuses.find((status) => status !== 'none' && status === observation.status) ?? 'none'
  );
}

export function historyGroups(visits: HistoryVisit[]): HistoryGroup[] {
  const groups: HistoryGroup[] = historyStatuses.map((status) => ({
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

export type HistoryPeriod = 'month' | 'quarter';

export type HistoryFilters = {
  status?: HistoryStatus;
  classification?: string;
  date?: string;
  quote?: 'yes' | 'no';
  photos?: 'with' | 'without';
};

export type FilterChoice<T extends string = string> = { value: T; label: string };

export type HistoryFilterChoices = {
  status: FilterChoice<HistoryStatus>[];
  classification: FilterChoice[];
  date: FilterChoice[];
  quote: FilterChoice<'yes' | 'no'>[];
  photos: FilterChoice<'with' | 'without'>[];
};

const dayMs = 24 * 60 * 60 * 1000;

const periodDays: Record<HistoryPeriod, number> = { month: 30, quarter: 90 };

const periodLabels: Record<HistoryPeriod, string> = {
  month: 'Último mes',
  quarter: 'Últimos 3 meses',
};

const statusLabels: Record<HistoryStatus, string> = {
  open: 'Abierta',
  closed: 'Cerrada',
  not_applicable: 'No aplica',
  none: 'Sin estado',
};

function isPeriod(value: string): value is HistoryPeriod {
  return value in periodDays;
}

function withinPeriod(iso: string, period: HistoryPeriod, now: Date) {
  const time = new Date(iso).getTime();
  return !Number.isNaN(time) && time >= now.getTime() - periodDays[period] * dayMs;
}

function yearOf(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : String(date.getFullYear());
}

function onDate(iso: string, date: string, now: Date) {
  return isPeriod(date) ? withinPeriod(iso, date, now) : yearOf(iso) === date;
}

function photosOf(observation: HistoryObservation) {
  return observation.photos.length > 0 ? 'with' : 'without';
}

function matches(observation: HistoryObservation, filters: HistoryFilters) {
  return (
    (!filters.status || groupOf(observation) === filters.status) &&
    (!filters.classification || observation.classification === filters.classification) &&
    (!filters.quote || observation.quoteRequired === filters.quote) &&
    (!filters.photos || photosOf(observation) === filters.photos)
  );
}

export function filterVisits(visits: HistoryVisit[], filters: HistoryFilters, now = new Date()) {
  if (activeFilterCount(filters) === 0) return visits;
  return visits.flatMap((visit) => {
    if (filters.date && !onDate(visit.date, filters.date, now)) return [];
    const observations = visit.observations.filter((observation) => matches(observation, filters));
    return observations.length ? [{ ...visit, observations }] : [];
  });
}

export function activeFilterCount(filters: HistoryFilters) {
  return Object.values(filters).filter((value) => value !== undefined).length;
}

function offered<T extends string>(choices: FilterChoice<T>[]) {
  return choices.length > 1 ? choices : [];
}

function dateChoices(visits: HistoryVisit[], now: Date): FilterChoice[] {
  const periods = (Object.keys(periodDays) as HistoryPeriod[]).filter(
    (period) =>
      visits.some((visit) => withinPeriod(visit.date, period, now)) &&
      visits.some((visit) => !withinPeriod(visit.date, period, now)),
  );
  const years = [...new Set(visits.flatMap((visit) => yearOf(visit.date) ?? []))].sort((a, b) =>
    b.localeCompare(a),
  );
  return [
    ...periods.map((period) => ({ value: period, label: periodLabels[period] })),
    ...offered(years.map((year) => ({ value: year, label: year }))),
  ];
}

export function historyFilterChoices(
  fields: FormField[],
  visits: HistoryVisit[],
  now = new Date(),
): HistoryFilterChoices {
  const observations = visits.flatMap((visit) => visit.observations);
  const present = (values: (string | undefined)[]) => new Set(values.filter(Boolean));
  const statuses = present(observations.map(groupOf));
  const classifications = present(observations.map((item) => item.classification));
  const quotes = present(observations.map((item) => item.quoteRequired));
  const photos = present(observations.map(photosOf));
  const classificationField = fields.find((field) => field.id === 'classification');
  const classificationOptions =
    classificationField?.type === 'choice' ? classificationField.options : [];

  return {
    status: offered(
      historyStatuses
        .filter((status) => statuses.has(status))
        .map((status) => ({ value: status, label: statusLabels[status] })),
    ),
    classification: offered(
      classificationOptions
        .filter((option) => classifications.has(option.value))
        .map((option) => ({ value: option.value, label: option.label })),
    ),
    date: dateChoices(visits, now),
    quote: offered(
      (['yes', 'no'] as const)
        .filter((value) => quotes.has(value))
        .map((value) => ({ value, label: value === 'yes' ? 'Sí' : 'No' })),
    ),
    photos: offered(
      (['with', 'without'] as const)
        .filter((value) => photos.has(value))
        .map((value) => ({ value, label: value === 'with' ? 'Con fotos' : 'Sin fotos' })),
    ),
  };
}

export const filterKeys: (keyof HistoryFilterChoices)[] = [
  'status',
  'classification',
  'date',
  'quote',
  'photos',
];

const quoteTags = { yes: 'Requiere cotización', no: 'No requiere cotización' };

export function filterTags(filters: HistoryFilters, choices: HistoryFilterChoices) {
  return filterKeys.flatMap((key) => {
    const value = filters[key];
    if (value === undefined) return [];
    const label =
      key === 'quote'
        ? quoteTags[value as 'yes' | 'no']
        : ((choices[key] as FilterChoice[]).find((choice) => choice.value === value)?.label ??
          value);
    return [{ key, label }];
  });
}
