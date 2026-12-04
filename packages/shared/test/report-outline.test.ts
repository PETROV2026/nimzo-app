import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formDefinitionSchema } from '../src/form-definition.ts';
import { serviceTypeText } from '../src/form-values.ts';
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
  const summary = reportSummary(checksForm, reportParts(checksForm, values));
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
    {
      id: 'main',
      title: 'Inspección',
      children: [
        { id: 'a', type: 'check', label: 'Válvula abierta' },
        { id: 'b', type: 'check', label: 'Batería cargada' },
      ],
    },
  ],
});

test('question observations get an unnumbered part and say which question they belong to', () => {
  const values = {
    a: { status: 'x' },
    b: { status: 'x' },
    question_observations: [
      { question: 'a', classification: 'noncritical_deficiency', observation: 'Corrosión' },
      { question: 'b', classification: 'critical_deficiency', observation: 'Batería baja' },
    ],
  };
  const parts = reportParts(observationsForm, values);
  assert.deepEqual(
    parts.map((part) => [part.number, part.title]),
    [
      [1, 'Inspección'],
      [undefined, 'Observaciones'],
    ],
  );
  const summary = reportSummary(observationsForm, parts);
  assert.deepEqual(
    summary.observations.map((item) => [item.where, item.text]),
    [
      ['1.2 Batería cargada', 'Batería baja'],
      ['1.1 Válvula abierta', 'Corrosión'],
    ],
  );
  assert.equal(summaryHeadline(summary), 'Opera con 1 deficiencia crítica');
  assert.equal(
    summaryDetail(summary),
    '2 puntos revisados: 0 correctos, 2 incorrectos y 0 no aplican. 2 observaciones: 1 deficiencia crítica y 1 deficiencia no crítica.',
  );
});

test('a form without question observations has no Observaciones part', () => {
  const parts = reportParts(observationsForm, { a: { status: 'ok' }, question_observations: [] });
  assert.deepEqual(
    parts.map((part) => part.title),
    ['Inspección'],
  );
});

test('an impairment puts the system out of service, and no findings say so', () => {
  const impaired = reportSummary(
    observationsForm,
    reportParts(observationsForm, {
      a: { status: 'x' },
      question_observations: [
        { question: 'a', classification: 'impairment', observation: 'Sin presión' },
      ],
    }),
  );
  assert.equal(summaryHeadline(impaired), 'Fuera de servicio');
  const clean = reportSummary(
    observationsForm,
    reportParts(observationsForm, { a: { status: 'ok' } }),
  );
  assert.equal(summaryHeadline(clean), 'Opera sin observaciones');
});

const itemsForm = formDefinitionSchema.parse({
  code: 'demo_items',
  version: 1,
  report: [],
  serviceObservations: true,
  sections: [],
  items: {
    id: 'valves',
    title: 'Válvula',
    addLabel: 'Agregar válvula',
    keyLabel: 'Número de válvula',
    sections: [
      {
        id: 'look',
        title: 'Inspección',
        children: [{ id: 'open', type: 'check', label: 'Abierta' }],
      },
      { id: 'test', title: 'Prueba', children: [{ id: 'flow', type: 'check', label: 'Flujo' }] },
    ],
  },
});

test('equipment parts are unnumbered and number their sections like the tablet', () => {
  const values = {
    valves: [
      { key: 'V-1', open: { status: 'ok' }, flow: { status: 'x' } },
      { key: 'V-2', open: { status: 'ok' }, flow: { status: 'ok' } },
    ],
    question_observations: [
      { question: 'valves:V-1:flow', classification: 'impairment', observation: 'Sin flujo' },
    ],
  };
  const parts = reportParts(itemsForm, values);
  assert.deepEqual(
    parts.map((part) => [part.number, part.title, part.blocks.map((block) => block.title)]),
    [
      [undefined, 'Válvula V-1', ['1. Inspección', '2. Prueba']],
      [undefined, 'Válvula V-2', ['1. Inspección', '2. Prueba']],
      [undefined, 'Observaciones', [undefined]],
    ],
  );
  assert.deepEqual(
    reportSummary(itemsForm, parts).observations.map((item) => item.where),
    ['2.1 Flujo · Válvula V-1'],
  );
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

test('the custom service type names the sections the technician chose', () => {
  const definition = formDefinitionSchema.parse({
    code: 'demo_custom',
    version: 1,
    report: [],
    sections: ['pumps', 'tanks', 'valves'].map((id) => ({
      id,
      title: id === 'pumps' ? 'Bombas' : id === 'tanks' ? 'Tanques' : 'Válvulas',
      children: [{ id: `${id}_check`, type: 'check', label: id }],
    })),
    serviceType: {
      label: 'Tipo de servicio',
      allowCustom: true,
      options: [{ value: 'annual', label: 'Anual', sections: ['pumps', 'tanks', 'valves'] }],
    },
  });
  const type = definition.serviceType!;
  assert.equal(
    serviceTypeText(type, definition.sections, {
      service_type: 'custom',
      custom_sections: ['valves', 'pumps'],
    }),
    'Otro: Bombas, Válvulas',
  );
  assert.equal(serviceTypeText(type, definition.sections, { service_type: 'custom' }), 'Otro');
  assert.equal(serviceTypeText(type, definition.sections, { service_type: 'annual' }), 'Anual');
});
