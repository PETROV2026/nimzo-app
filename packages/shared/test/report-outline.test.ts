import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formDefinitionSchema } from '../src/form-definition.ts';
import {
  reportParts,
  reportSummary,
  summaryDetail,
  summaryHeadline,
} from '../src/report-outline.ts';

const checksForm = formDefinitionSchema.parse({
  code: 'demo_checks',
  version: 1,
  report: [],
  sections: [
    {
      id: 'main',
      title: 'Inspección',
      children: [
        { id: 'a', type: 'check', label: 'A' },
        { id: 'q', type: 'yes_no', label: 'Q' },
        { id: 'b', type: 'check', label: 'B', visibleWhen: { field: 'q', equals: 'yes' } },
        { type: 'group', id: 'g', children: [{ id: 'c', type: 'check', label: 'C' }] },
        {
          type: 'list',
          id: 'rows',
          label: 'Filas',
          addLabel: 'Agregar fila',
          children: [{ id: 'd', type: 'check', label: 'D' }],
        },
        {
          type: 'table',
          id: 'runs',
          rows: [
            { id: 'r1', label: 'R1' },
            { id: 'r2', label: 'R2' },
          ],
          columns: [{ id: 'e', type: 'check', label: 'E' }],
        },
      ],
    },
  ],
});

test('counts every visible check, inside groups, lists and tables', () => {
  const values = {
    a: { status: 'ok' },
    q: 'no',
    b: { status: 'x' },
    c: { status: 'na' },
    rows: [{ d: { status: 'ok' } }, { d: { status: 'x' } }],
    runs: { r1: { e: { status: 'ok' } }, r2: { e: { status: 'x' } } },
  };
  const summary = reportSummary(reportParts(checksForm, values));
  assert.deepEqual(summary.counts, { ok: 3, x: 2, na: 1 });
  assert.equal(summaryHeadline(summary), 'Opera con observaciones');
  assert.equal(
    summaryDetail(summary),
    '6 puntos revisados: 3 correctos, 2 incorrectos y 1 no aplica.',
  );
});

const observationsForm = formDefinitionSchema.parse({
  code: 'demo_observations',
  version: 1,
  report: [],
  serviceObservations: true,
  sections: [
    { id: 'main', title: 'Inspección', children: [{ id: 'a', type: 'check', label: 'A' }] },
  ],
});

test('observations get their own numbered part and go from most to least severe', () => {
  const values = {
    a: { status: 'ok' },
    service_observations: [
      { classification: 'noncritical_deficiency', observation: 'Corrosión' },
      { classification: 'critical_deficiency', observation: 'Batería baja' },
    ],
  };
  const parts = reportParts(observationsForm, values);
  assert.deepEqual(
    parts.map((part) => [part.number, part.title]),
    [
      [1, 'Inspección'],
      [2, 'Observaciones'],
    ],
  );
  const summary = reportSummary(parts);
  assert.deepEqual(
    summary.observations.map((item) => [item.part, item.text]),
    [
      [2, 'Batería baja'],
      [2, 'Corrosión'],
    ],
  );
  assert.equal(summaryHeadline(summary), 'Opera con 1 deficiencia crítica');
  assert.equal(
    summaryDetail(summary),
    '1 punto revisado: 1 correcto, 0 incorrectos y 0 no aplican. 2 observaciones: 1 deficiencia crítica y 1 deficiencia no crítica.',
  );
});

test('an impairment puts the system out of service, and no findings say so', () => {
  const impaired = reportSummary(
    reportParts(observationsForm, {
      a: { status: 'ok' },
      service_observations: [{ classification: 'impairment', observation: 'Sin presión' }],
    }),
  );
  assert.equal(summaryHeadline(impaired), 'Fuera de servicio');
  const clean = reportSummary(reportParts(observationsForm, { a: { status: 'ok' } }));
  assert.equal(summaryHeadline(clean), 'Opera sin observaciones');
});

test('parts keep the section number of the form, like the tablet', () => {
  const definition = formDefinitionSchema.parse({
    code: 'test_form',
    version: 1,
    report: [],
    sections: ['one', 'two', 'three'].map((id) => ({
      id,
      title: id,
      children: [{ id: `${id}_check`, type: 'check', label: id }],
    })),
    serviceType: {
      label: 'Tipo de servicio',
      allowCustom: false,
      options: [{ value: 'semestral', label: 'Semestral', sections: ['two', 'three'] }],
    },
  });
  const parts = reportParts(definition, { service_type: 'semestral' });
  assert.deepEqual(
    parts.map((part) => [part.title, part.number]),
    [
      ['two', 2],
      ['three', 3],
    ],
  );
});
