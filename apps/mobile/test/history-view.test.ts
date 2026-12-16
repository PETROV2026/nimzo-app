import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { observationFields } from '../../../packages/shared/src/form-definition.ts';
import {
  activeFilterCount,
  filterTags,
  filterVisits,
  historyCount,
  historyDetails,
  historyGroups,
  historyStamp,
  historySummary,
  historyDate,
  historyFilterChoices,
  historyTitles,
  maxHistoryVisits,
  optionLabel,
  recentVisits,
  severityTone,
  withContent,
} from '../src/reports/history-view.ts';
import type { HistoryVisit } from '../src/reports/observation-history.ts';

function visit(reportId: string, count: number): HistoryVisit {
  return {
    reportId,
    date: '2026-11-14T12:00:00.000Z',
    formTitle: 'Prueba',
    observations: Array.from({ length: count }, () => ({ source: 'report', photos: [] })),
  };
}

describe('history view', () => {
  test('labels come from the observation fields', () => {
    assert.equal(
      optionLabel(observationFields, 'classification', 'critical_deficiency'),
      'Deficiencia crítica',
    );
    assert.equal(
      optionLabel(observationFields, 'classification', 'noncritical_deficiency'),
      'Deficiencia no crítica',
    );
    assert.equal(
      optionLabel(observationFields, 'classification', 'impairment'),
      'Fuera de servicio',
    );
    assert.equal(optionLabel(observationFields, 'status', 'open'), 'Abierta');
    assert.equal(optionLabel(observationFields, 'status', 'closed'), 'Cerrada');
  });

  test('unknown or missing codes have no label', () => {
    assert.equal(optionLabel(observationFields, 'classification', 'b'), undefined);
    assert.equal(optionLabel(observationFields, 'classification', undefined), undefined);
    assert.equal(optionLabel(observationFields, 'observation', 'open'), undefined);
  });

  test('severity tones follow the classification buttons', () => {
    assert.equal(severityTone('noncritical_deficiency'), 'neutral');
    assert.equal(severityTone('critical_deficiency'), 'danger');
    assert.equal(severityTone('impairment'), 'destructive');
    assert.equal(severityTone(undefined), 'neutral');
    assert.equal(severityTone('b'), 'neutral');
  });

  test('titles come from the catalog and never show the code', () => {
    const titleFor = historyTitles(
      [
        { code: 'diesel_pump_monthly', name: 'Bomba diésel', subtitle: 'Mensual' },
        { code: 'observations_report', name: 'Reporte de observaciones', subtitle: null },
      ],
      (form) => (form.subtitle ? `${form.name} · ${form.subtitle}` : form.name),
    );
    assert.equal(titleFor('diesel_pump_monthly'), 'Bomba diésel · Mensual');
    assert.equal(titleFor('observations_report'), 'Reporte de observaciones');
    assert.equal(titleFor('missing_form'), 'Formato');
  });

  test('dates read as a long Spanish date', () => {
    assert.equal(historyDate('2026-11-14T12:00:00.000Z'), '14 de noviembre de 2026');
    assert.equal(historyDate('not a date'), 'Sin fecha');
  });

  test('the count adds every observation of every visit', () => {
    assert.equal(historyCount([]), 0);
    assert.equal(historyCount([visit('a', 1), visit('b', 2)]), 3);
  });

  test('blank observations and visits left empty are dropped', () => {
    const blank = { source: 'report' as const, photos: [] };
    const filled = { source: 'question' as const, observation: 'Fuga', photos: [] };
    const photoOnly = { source: 'legacy' as const, photos: ['file:///a.jpg'] };
    const classified = {
      source: 'report' as const,
      classification: 'impairment',
      photos: [],
    };
    const visits = [
      { ...visit('a', 0), observations: [blank, filled] },
      { ...visit('b', 0), observations: [blank] },
      { ...visit('c', 0), observations: [photoOnly, classified] },
    ];
    assert.deepEqual(withContent(visits), [
      { ...visit('a', 0), observations: [filled] },
      { ...visit('c', 0), observations: [photoOnly, classified] },
    ]);
  });

  test('only the newest visits are shown', () => {
    const few = [visit('a', 1), visit('b', 1)];
    assert.deepEqual(recentVisits(few), { shown: few, truncated: false });
    const many = Array.from({ length: maxHistoryVisits + 3 }, (_, index) => visit(`${index}`, 1));
    const result = recentVisits(many);
    assert.equal(maxHistoryVisits, 20);
    assert.equal(result.shown.length, 20);
    assert.equal(result.shown[0]?.reportId, '0');
    assert.equal(result.truncated, true);
    const exact = many.slice(0, 20);
    assert.equal(recentVisits(exact).truncated, false);
  });

  test('the summary counts observations, visits and the ones still open', () => {
    const visits: HistoryVisit[] = [
      {
        ...visit('a', 0),
        observations: [
          { source: 'report', status: 'open', photos: [] },
          { source: 'question', status: 'closed', photos: [] },
        ],
      },
      { ...visit('b', 0), observations: [{ source: 'question', status: 'open', photos: [] }] },
    ];
    assert.deepEqual(historySummary(visits), {
      observations: 3,
      visits: 2,
      open: 2,
      text: '3 observaciones en 2 visitas',
    });
    assert.equal(historySummary([visit('c', 1)]).text, '1 observación en 1 visita');
  });

  test('the list is split into open, closed and unknown, newest first', () => {
    const visits: HistoryVisit[] = [
      {
        reportId: 'new',
        date: '2026-11-20T12:00:00.000Z',
        formTitle: 'Nuevo',
        observations: [
          { source: 'report', status: 'open', observation: 'A', photos: [] },
          { source: 'legacy', observation: 'B', photos: [] },
        ],
      },
      {
        reportId: 'old',
        date: '2026-10-01T12:00:00.000Z',
        formTitle: 'Viejo',
        observations: [
          { source: 'question', status: 'open', observation: 'C', photos: [] },
          { source: 'report', status: 'closed', observation: 'D', photos: [] },
        ],
      },
    ];
    const groups = historyGroups(visits);
    assert.deepEqual(
      groups.map((group) => [
        group.title,
        group.entries.map((entry) => entry.observation.observation),
      ]),
      [
        ['Siguen abiertas', ['A', 'C']],
        ['Cerradas', ['D']],
        ['Sin estado', ['B']],
      ],
    );
    assert.equal(groups[0].entries[1].formTitle, 'Viejo');
    assert.equal(groups[0].entries[1].date, '2026-10-01T12:00:00.000Z');
    assert.deepEqual(
      historyGroups([visit('x', 1)]).map((group) => group.title),
      ['Sin estado'],
    );
  });

  test('the date stamp shows the day apart from the month and year', () => {
    assert.deepEqual(historyStamp('2026-11-14T12:00:00.000Z'), { day: '14', month: 'nov 2026' });
    assert.deepEqual(historyStamp('nope'), { day: '–', month: 'Sin fecha' });
  });

  test('the preview lists only the filled details with their labels', () => {
    assert.deepEqual(
      historyDetails(observationFields, {
        source: 'report',
        system: 'Bomba',
        location: 'Cuarto de bombas',
        question: 'Nivel de electrolito',
        quoteRequired: 'yes',
        closedOn: '2026-02-03',
        impact: 'Sin presión',
        photos: [],
      }),
      [
        { label: 'Sistema', value: 'Bomba' },
        { label: 'Ubicación', value: 'Cuarto de bombas' },
        { label: 'Pregunta', value: 'Nivel de electrolito' },
        { label: 'Impacto', value: 'Sin presión' },
        { label: '¿Requiere cotización?', value: 'Sí' },
        { label: 'Fecha de cierre', value: '3 de febrero de 2026' },
      ],
    );
  });

  test('"No aplica" is a status with its own group', () => {
    assert.equal(optionLabel(observationFields, 'status', 'not_applicable'), 'No aplica');
    const groups = historyGroups([
      {
        reportId: 'r',
        date: '2026-11-20T12:00:00.000Z',
        formTitle: 'Prueba',
        observations: [
          { source: 'report', observation: 'A', photos: [] },
          { source: 'report', status: 'not_applicable', observation: 'B', photos: [] },
          { source: 'report', status: 'closed', observation: 'C', photos: [] },
        ],
      },
    ]);
    assert.deepEqual(
      groups.map((group) => group.title),
      ['Cerradas', 'No aplica', 'Sin estado'],
    );
  });
});

describe('history filters', () => {
  const now = new Date('2026-12-16T12:00:00.000Z');
  const visits: HistoryVisit[] = [
    {
      reportId: 'v1',
      date: '2026-12-10T12:00:00.000Z',
      formTitle: 'Bomba diésel · Mensual',
      observations: [
        {
          source: 'report',
          status: 'open',
          classification: 'critical_deficiency',
          quoteRequired: 'yes',
          observation: 'A',
          photos: ['a.jpg'],
        },
        {
          source: 'question',
          status: 'closed',
          classification: 'noncritical_deficiency',
          quoteRequired: 'no',
          observation: 'B',
          photos: [],
        },
      ],
    },
    {
      reportId: 'v2',
      date: '2026-08-01T12:00:00.000Z',
      formTitle: 'Reporte de observaciones',
      observations: [
        {
          source: 'report',
          status: 'not_applicable',
          classification: 'impairment',
          observation: 'C',
          photos: [],
        },
        { source: 'legacy', observation: 'D', photos: [] },
      ],
    },
    {
      reportId: 'v3',
      date: '2025-10-01T12:00:00.000Z',
      formTitle: 'Bomba diésel · Mensual',
      observations: [
        {
          source: 'report',
          status: 'open',
          classification: 'critical_deficiency',
          observation: 'E',
          photos: [],
        },
      ],
    },
  ];

  function texts(result: HistoryVisit[]) {
    return result.flatMap((visit) => visit.observations.map((item) => item.observation));
  }

  test('no filters keep every visit', () => {
    assert.deepEqual(filterVisits(visits, {}, now), visits);
  });

  test('the status filter keeps one status, including no status', () => {
    assert.deepEqual(texts(filterVisits(visits, { status: 'open' }, now)), ['A', 'E']);
    assert.deepEqual(texts(filterVisits(visits, { status: 'not_applicable' }, now)), ['C']);
    assert.deepEqual(texts(filterVisits(visits, { status: 'none' }, now)), ['D']);
  });

  test('the classification filter keeps one classification', () => {
    assert.deepEqual(texts(filterVisits(visits, { classification: 'critical_deficiency' }, now)), [
      'A',
      'E',
    ]);
  });

  test('the year filter keeps the visits of that year and drops the others', () => {
    assert.deepEqual(texts(filterVisits(visits, { date: '2026' }, now)), ['A', 'B', 'C', 'D']);
    const result = filterVisits(visits, { date: '2025' }, now);
    assert.deepEqual(texts(result), ['E']);
    assert.deepEqual(
      result.map((visit) => visit.reportId),
      ['v3'],
    );
  });

  test('the quote filter keeps the observations that need a quote or not', () => {
    assert.deepEqual(texts(filterVisits(visits, { quote: 'yes' }, now)), ['A']);
    assert.deepEqual(texts(filterVisits(visits, { quote: 'no' }, now)), ['B']);
  });

  test('the photos filter keeps observations with or without photos', () => {
    assert.deepEqual(texts(filterVisits(visits, { photos: 'with' }, now)), ['A']);
    assert.deepEqual(texts(filterVisits(visits, { photos: 'without' }, now)), ['B', 'C', 'D', 'E']);
  });

  test('the recent dates keep the visits of the last month or three months', () => {
    assert.deepEqual(texts(filterVisits(visits, { date: 'month' }, now)), ['A', 'B']);
    assert.deepEqual(texts(filterVisits(visits, { date: 'quarter' }, now)), ['A', 'B']);
  });

  test('filters add up', () => {
    assert.deepEqual(texts(filterVisits(visits, { status: 'open', date: '2026' }, now)), ['A']);
  });

  test('the count says how many filters are on', () => {
    assert.equal(activeFilterCount({}), 0);
    assert.equal(activeFilterCount({ status: 'open', date: '2026' }), 2);
  });

  test('the choices offer only the values the history has', () => {
    assert.deepEqual(historyFilterChoices(observationFields, visits, now), {
      status: [
        { value: 'open', label: 'Abierta' },
        { value: 'closed', label: 'Cerrada' },
        { value: 'not_applicable', label: 'No aplica' },
        { value: 'none', label: 'Sin estado' },
      ],
      classification: [
        { value: 'noncritical_deficiency', label: 'Deficiencia no crítica' },
        { value: 'critical_deficiency', label: 'Deficiencia crítica' },
        { value: 'impairment', label: 'Fuera de servicio' },
      ],
      date: [
        { value: 'month', label: 'Último mes' },
        { value: 'quarter', label: 'Últimos 3 meses' },
        { value: '2026', label: '2026' },
        { value: '2025', label: '2025' },
      ],
      quote: [
        { value: 'yes', label: 'Sí' },
        { value: 'no', label: 'No' },
      ],
      photos: [
        { value: 'with', label: 'Con fotos' },
        { value: 'without', label: 'Sin fotos' },
      ],
    });
  });

  test('years are offered only when the history has more than one', () => {
    const recent: HistoryVisit[] = [
      { ...visits[0], date: '2026-12-10T12:00:00.000Z' },
      { ...visits[1], date: '2026-03-01T12:00:00.000Z' },
    ];
    assert.deepEqual(historyFilterChoices(observationFields, recent, now).date, [
      { value: 'month', label: 'Último mes' },
      { value: 'quarter', label: 'Últimos 3 meses' },
    ]);
  });

  test('a filter that would not change the list is not offered', () => {
    assert.deepEqual(historyFilterChoices(observationFields, [visit('x', 1)], now), {
      status: [],
      classification: [],
      date: [],
      quote: [],
      photos: [],
    });
  });

  test('the tags name each active filter in the order of the dialog', () => {
    const choices = historyFilterChoices(observationFields, visits, now);
    assert.deepEqual(
      filterTags(
        {
          photos: 'with',
          quote: 'yes',
          status: 'open',
          date: '2025',
          classification: 'impairment',
        },
        choices,
      ),
      [
        { key: 'status', label: 'Abierta' },
        { key: 'classification', label: 'Fuera de servicio' },
        { key: 'date', label: '2025' },
        { key: 'quote', label: 'Requiere cotización' },
        { key: 'photos', label: 'Con fotos' },
      ],
    );
    assert.deepEqual(filterTags({ quote: 'no' }, choices), [
      { key: 'quote', label: 'No requiere cotización' },
    ]);
    assert.deepEqual(filterTags({}, choices), []);
  });
});
