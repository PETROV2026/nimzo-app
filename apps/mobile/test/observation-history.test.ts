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
      titleFor,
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
            {
              question: 'pressure',
              observation: 'Baja',
              classification: 'a',
              status: 'closed',
              location: 'Tablero',
              photos: [],
            },
          ],
          ...legacy,
        }),
      ],
      null,
      definitionFor,
      titleFor,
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
        status: 'closed',
        location: 'Tablero',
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
      titleFor,
    );
    assert.equal(visits.length, 1);
    assert.deepEqual(visits[0]?.observations, [
      { source: 'report', observation: 'ok', photos: [] },
    ]);
  });

  test('history keeps every detail of an observation', () => {
    const [visit] = observationHistory(
      [
        report('a', '2026-01-01T10:00:00Z', {
          client_observations: [
            {
              system: 'Bomba contra incendio',
              component: 'Bomba jockey',
              location: 'Cuarto de bombas',
              classification: 'impairment',
              status: 'closed',
              closed_on: '2026-02-03',
              quote_required: 'yes',
              observation: 'Fuera de servicio',
              impact: 'Sin presión',
              corrective_action: 'Cambiar el contactor',
              photos: [],
            },
          ],
        }),
      ],
      null,
      definitionFor,
      titleFor,
    );
    assert.deepEqual(visit?.observations, [
      {
        source: 'report',
        system: 'Bomba contra incendio',
        component: 'Bomba jockey',
        location: 'Cuarto de bombas',
        classification: 'impairment',
        status: 'closed',
        closedOn: '2026-02-03',
        quoteRequired: 'yes',
        observation: 'Fuera de servicio',
        impact: 'Sin presión',
        correctiveAction: 'Cambiar el contactor',
        photos: [],
      },
    ]);
  });

  test('history resolves labels of top level, list row and items keys', () => {
    const device = { id: 'status', type: 'check', label: 'Estado del dispositivo' };
    const list = {
      id: 'devices',
      type: 'list',
      label: 'Dispositivos',
      addLabel: 'Agregar',
      children: [device],
    };
    const flat = formDefinitionSchema.parse({
      code: 'flat_form',
      version: 1,
      report: [],
      sections: [
        {
          id: 'main',
          title: 'Principal',
          children: [{ id: 'top', type: 'check', label: 'Nivel general' }, list],
        },
      ],
    });
    const perUnit = formDefinitionSchema.parse({
      code: 'unit_form',
      version: 1,
      report: [],
      sections: [],
      items: {
        id: 'units',
        title: 'Equipos',
        addLabel: 'Agregar equipo',
        keyLabel: 'Número',
        sections: [
          {
            id: 'unit',
            title: 'Equipo',
            children: [{ id: 'pressure', type: 'check', label: 'Presión del equipo' }, list],
          },
        ],
      },
    });
    const byCode: Record<string, typeof flat> = { flat_form: flat, unit_form: perUnit };
    const visits = observationHistory(
      [
        report(
          'a',
          '2026-01-01T10:00:00Z',
          {
            devices: [{ row_id: 'r1' }],
            question_observations: [
              { question: 'top', observation: '1' },
              { question: 'devices:r1:status', observation: '2' },
              { question: 'gone', observation: '3' },
            ],
          },
          'flat_form',
        ),
        report(
          'b',
          '2026-01-02T10:00:00Z',
          {
            units: [{ key: 'U-1', devices: [{ row_id: 'r2' }] }],
            question_observations: [
              { question: 'units:U-1:pressure', observation: '4' },
              { question: 'units:U-1:devices:r2:status', observation: '5' },
              { question: 'units:U-9:pressure', observation: '6' },
            ],
          },
          'unit_form',
        ),
      ],
      null,
      (code) => byCode[code],
      (code) => `Título ${code}`,
    );
    assert.deepEqual(
      visits.map((visit) => visit.formTitle),
      ['Título unit_form', 'Título flat_form'],
    );
    assert.deepEqual(
      visits.flatMap((visit) => visit.observations.map((entry) => entry.question)),
      [
        'Presión del equipo',
        'Estado del dispositivo',
        undefined,
        'Nivel general',
        'Estado del dispositivo',
        undefined,
      ],
    );
  });
});
