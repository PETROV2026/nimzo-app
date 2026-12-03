import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { observationFields } from '../../../packages/shared/src/form-definition.ts';
import {
  historyCount,
  historyDetails,
  historyGroups,
  historyStamp,
  historySummary,
  historyDate,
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
});
