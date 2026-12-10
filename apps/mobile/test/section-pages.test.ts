import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { formDefinitionSchema } from '../../../packages/shared/src/form-definition.ts';
import {
  adjacentTargets,
  closingSectionId,
  currentTarget,
  leadSectionId,
  pageOfField,
  reviewFocus,
} from '../src/forms/section-pages.ts';

const check = (id: string) => ({ id, type: 'check', label: id, required: true });
const text = (id: string) => ({ id, type: 'text', label: id, required: true });

const sectionsForm = formDefinitionSchema.parse({
  code: 'test_form',
  version: 1,
  report: [text('inspector')],
  header: [text('building')],
  serviceType: {
    options: [
      { value: 'full', label: 'Completo', sections: ['pumps', 'tanks'] },
      { value: 'short', label: 'Corto', sections: ['tanks'] },
    ],
  },
  serviceObservations: true,
  sections: [
    {
      id: 'pumps',
      title: 'Bombas',
      children: [
        check('pressure'),
        {
          type: 'group',
          id: 'engine',
          label: 'Motor',
          children: [check('oil')],
        },
      ],
    },
    {
      id: 'tanks',
      title: 'Tanques',
      children: [
        {
          id: 'devices',
          type: 'list',
          label: 'Dispositivos',
          addLabel: 'Agregar dispositivo',
          children: [check('device_status')],
        },
      ],
    },
  ],
});

const itemsForm = formDefinitionSchema.parse({
  code: 'test_items',
  version: 1,
  report: [text('inspector')],
  serviceObservations: true,
  sections: [],
  items: {
    id: 'units',
    title: 'Equipos',
    addLabel: 'Agregar equipo',
    keyLabel: 'Número',
    sections: [{ id: 'unit', title: 'Equipo', children: [check('valve')] }],
  },
});

const x = { status: 'x' };

function observation(question: string) {
  return { question, observation: '', classification: '', photos: [] };
}

describe('pageOfField', () => {
  const values = { service_type: 'full' };

  test('report and header fields live in their own views', () => {
    assert.equal(pageOfField(sectionsForm, values, 'inspector'), 'report');
    assert.equal(pageOfField(sectionsForm, values, 'building'), 'header');
  });

  test('the service type and its custom sections live in the service type view', () => {
    assert.equal(pageOfField(sectionsForm, values, 'service_type'), 'service_type');
    assert.equal(pageOfField(sectionsForm, values, 'custom_sections'), 'service_type');
  });

  test('a field inside a numbered section lives in that section, also inside groups', () => {
    assert.equal(pageOfField(sectionsForm, values, 'pressure'), 'pumps');
    assert.equal(pageOfField(sectionsForm, values, 'oil'), 'pumps');
  });

  test('a field in a list row lives in the section that holds the list', () => {
    assert.equal(pageOfField(sectionsForm, values, 'devices'), 'tanks');
    assert.equal(pageOfField(sectionsForm, values, 'devices.2.device_status'), 'tanks');
  });

  test('every path of an equipment lives in the items view', () => {
    assert.equal(pageOfField(itemsForm, {}, 'units'), 'items');
    assert.equal(pageOfField(itemsForm, {}, 'units.0.service_type'), 'items');
    assert.equal(pageOfField(itemsForm, {}, 'units.1.valve'), 'items');
  });

  test('comments live in the comments view', () => {
    assert.equal(pageOfField(sectionsForm, values, 'comments'), 'comments');
  });

  test('an observation lives in the view of the question it observes', () => {
    const answers = {
      service_type: 'full',
      oil: x,
      question_observations: [observation('oil')],
    };
    assert.equal(
      pageOfField(sectionsForm, answers, 'question_observations.0.observation'),
      'pumps',
    );

    const rowId = 'row-1';
    const listAnswers = {
      service_type: 'full',
      devices: [{ row_id: rowId, device_status: x }],
      question_observations: [observation(`devices:${rowId}:device_status`)],
    };
    assert.equal(
      pageOfField(sectionsForm, listAnswers, 'question_observations.0.classification'),
      'tanks',
    );
  });

  test('an observation of an equipment question lives in the items view', () => {
    const answers = {
      units: [{ key: 'V-1', valve: x }],
      question_observations: [observation('units:V-1:valve')],
    };
    assert.equal(pageOfField(itemsForm, answers, 'question_observations.0.observation'), 'items');
  });

  test('an unknown path has no view', () => {
    assert.equal(pageOfField(sectionsForm, values, 'nothing'), undefined);
    assert.equal(
      pageOfField(sectionsForm, values, 'question_observations.4.observation'),
      undefined,
    );
  });
});

describe('reviewFocus', () => {
  const values = { service_type: 'full', oil: x, question_observations: [observation('oil')] };
  const order = [
    leadSectionId,
    'report',
    'header',
    'service_type',
    'pumps',
    'tanks',
    'comments',
    closingSectionId,
  ];
  const base = {
    definition: sectionsForm,
    values,
    order,
    leadMissing: false,
    closingMissing: false,
  };

  test('a missing client and branch comes first', () => {
    assert.deepEqual(
      reviewFocus({ ...base, missing: ['inspector'], leadMissing: true, closingMissing: true }),
      { page: leadSectionId },
    );
  });

  test('then the first missing field, in its view', () => {
    assert.deepEqual(reviewFocus({ ...base, missing: ['building', 'pressure'] }), {
      page: 'header',
      field: 'building',
    });
    assert.deepEqual(reviewFocus({ ...base, missing: ['pressure'], closingMissing: true }), {
      page: 'pumps',
      field: 'pressure',
    });
  });

  test('an incomplete observation goes to its question and opens it', () => {
    assert.deepEqual(reviewFocus({ ...base, missing: ['question_observations.0.observation'] }), {
      page: 'pumps',
      field: 'oil',
      question: 'oil',
    });
  });

  test('the missing field whose view comes first wins, even when listed later', () => {
    assert.deepEqual(
      reviewFocus({
        ...base,
        missing: ['devices.0.device_status', 'question_observations.0.observation'],
      }),
      { page: 'pumps', field: 'oil', question: 'oil' },
    );
    assert.deepEqual(reviewFocus({ ...base, missing: ['pressure', 'building'] }), {
      page: 'header',
      field: 'building',
    });
  });

  test('within one view the listed order is kept', () => {
    assert.deepEqual(reviewFocus({ ...base, missing: ['oil', 'pressure'] }), {
      page: 'pumps',
      field: 'oil',
    });
  });

  test('a missing id without a view is skipped', () => {
    assert.deepEqual(
      reviewFocus({
        ...base,
        missing: ['question_observations.9.observation', 'nothing', 'pressure'],
      }),
      { page: 'pumps', field: 'pressure' },
    );
    assert.deepEqual(
      reviewFocus({ ...base, order: ['report', 'comments'], missing: ['pressure', 'inspector'] }),
      { page: 'report', field: 'inspector' },
    );
    assert.deepEqual(reviewFocus({ ...base, missing: ['nothing'], closingMissing: true }), {
      page: closingSectionId,
    });
  });

  test('missing signatures come last', () => {
    assert.deepEqual(reviewFocus({ ...base, missing: [], closingMissing: true }), {
      page: closingSectionId,
    });
  });

  test('nothing missing has no focus', () => {
    assert.equal(reviewFocus({ ...base, missing: [] }), undefined);
  });
});

describe('adjacentTargets', () => {
  const targets = [{ id: 'service' }, { id: 'report' }, { id: 'pumps' }];

  test('the first view has only a next one', () => {
    assert.deepEqual(adjacentTargets(targets, 'service'), {
      index: 0,
      previous: undefined,
      next: { id: 'report' },
    });
  });

  test('a middle view has both', () => {
    assert.deepEqual(adjacentTargets(targets, 'report'), {
      index: 1,
      previous: { id: 'service' },
      next: { id: 'pumps' },
    });
  });

  test('the last view has only a previous one', () => {
    assert.deepEqual(adjacentTargets(targets, 'pumps'), {
      index: 2,
      previous: { id: 'report' },
      next: undefined,
    });
  });

  test('an unknown view has neither', () => {
    assert.deepEqual(adjacentTargets(targets, 'gone'), {
      index: -1,
      previous: undefined,
      next: undefined,
    });
  });
});

describe('currentTarget', () => {
  test('keeps the selected view while it exists', () => {
    assert.equal(currentTarget(['report', 'pumps'], 'pumps', ['report', 'pumps']), 'pumps');
  });

  test('falls back to the closest earlier view when the selected one disappears', () => {
    const before = ['report', 'service_type', 'pumps', 'tanks', 'comments'];
    const after = ['report', 'service_type', 'tanks', 'comments'];
    assert.equal(currentTarget(after, 'pumps', before), 'service_type');
  });

  test('falls back to the next view when no earlier one is left', () => {
    assert.equal(currentTarget(['tanks', 'comments'], 'pumps', ['pumps', 'tanks']), 'tanks');
  });

  test('falls back to the first view when the selected one was never there', () => {
    assert.equal(currentTarget(['service', 'pumps'], 'report', ['service', 'pumps']), 'service');
  });
});

test('an observations list with no observation takes the technician to its section', () => {
  const definition = formDefinitionSchema.parse({
    code: 'test_observations',
    version: 1,
    report: [{ id: 'execution_date', type: 'date', label: 'Fecha' }],
    sections: [
      {
        id: 'observations',
        title: 'Observaciones',
        children: [{ type: 'observations', id: 'client_observations', required: true }],
      },
    ],
  });
  assert.deepEqual(
    reviewFocus({
      definition,
      values: {},
      missing: ['client_observations'],
      order: [leadSectionId, 'report', 'observations', closingSectionId],
      leadMissing: false,
      closingMissing: false,
    }),
    { page: 'observations', field: 'client_observations' },
  );
});
