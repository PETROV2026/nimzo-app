import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { formDefinitionSchema } from '../../../packages/shared/src/form-definition.ts';
import { observationHistory } from '../src/reports/observation-history.ts';
import type { LocalReport } from '../src/reports/reports-db.ts';

const definition = formDefinitionSchema.parse({
  code: 'test_form',
  version: 1,
  report: [],
  sections: [
    {
      id: 'battery',
      title: 'Batería',
      children: [{ id: 'pressure', type: 'check', label: 'Presión de la batería' }],
    },
  ],
});

const definitionFor = (code: string) => (code === 'test_form' ? definition : undefined);
const titleFor = (code: string) => (code === 'test_form' ? 'Prueba · Anual' : undefined);

function report(id: string, startedAt: string, answers: unknown, formCode = 'test_form') {
  return { id, formCode, startedAt, answers } as unknown as LocalReport;
}

const legacy = { service_observations: [{ observation: 'Fuga', classification: 'b' }] };

describe('observation history', () => {
  test('history groups observations by visit, newest first', () => {
    const visits = observationHistory(
      [report('a', '2026-01-01T10:00:00Z', legacy), report('b', '2026-03-01T10:00:00Z', legacy)],
      null,
      definitionFor,
      titleFor,
    );
    assert.deepEqual(
      visits.map((visit) => visit.reportId),
      ['b', 'a'],
    );
    assert.equal(visits[0]?.formTitle, 'Prueba · Anual');
    assert.equal(visits[0]?.date, '2026-03-01T10:00:00Z');
  });

  test('history skips the current report', () => {
    const visits = observationHistory(
      [report('a', '2026-01-01T10:00:00Z', legacy), report('b', '2026-03-01T10:00:00Z', legacy)],
      'b',
      definitionFor,
    );
    assert.deepEqual(
      visits.map((visit) => visit.reportId),
      ['a'],
    );
  });

  test('history reads report, question and legacy observations', () => {
    const [visit] = observationHistory(
      [
        report('a', '2026-01-01T10:00:00Z', {
          client_observations: [
            {
              observation: 'Tubo oxidado',
              classification: 'critical',
              status: 'open',
              location: 'Cuarto de bombas',
              photos: [{ uri: 'file:///a.jpg' }, { name: 'sin uri' }],
            },
          ],
          question_observations: [
            { question: 'battery:pressure', observation: 'Baja', classification: 'a', photos: [] },
          ],
          ...legacy,
        }),
      ],
      null,
      definitionFor,
    );
    assert.deepEqual(visit?.observations, [
      {
        source: 'report',
        classification: 'critical',
        observation: 'Tubo oxidado',
        status: 'open',
        location: 'Cuarto de bombas',
        photos: ['file:///a.jpg'],
      },
      {
        source: 'question',
        classification: 'a',
        observation: 'Baja',
        question: 'Presión de la batería',
        photos: [],
      },
      { source: 'legacy', classification: 'b', observation: 'Fuga', photos: [] },
    ]);
  });

  test('history ignores malformed rows', () => {
    const visits = observationHistory(
      [
        null,
        report('a', '2026-01-01T10:00:00Z', 'texto'),
        report('b', '2026-01-02T10:00:00Z', {
          client_observations: [null, 'x', { observation: 'ok', photos: 'no' }],
          question_observations: 'no',
          service_observations: [[]],
        }),
        report('c', '2026-01-03T10:00:00Z', legacy, 'unknown_form'),
        report('d', '2026-01-04T10:00:00Z', {}),
      ] as unknown as LocalReport[],
      null,
      definitionFor,
    );
    assert.equal(visits.length, 1);
    assert.deepEqual(visits[0]?.observations, [
      {
        source: 'report',
        classification: undefined,
        observation: 'ok',
        status: undefined,
        location: undefined,
        photos: [],
      },
    ]);
  });
});
