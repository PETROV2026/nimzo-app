import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  formDefinitionSchema,
  observationFields,
  questionObservationFields,
  questionObservationsKey,
} from '../../../packages/shared/src/form-definition.ts';
import {
  formProgress,
  hasAnswer,
  missingRequired,
  sameAnswers,
  visibleValues,
} from '../../../packages/shared/src/form-values.ts';
import {
  blankObservation,
  entriesOf,
  fails,
  isBlank,
  isIncomplete,
  keepQuestionObservations,
  observedQuestionName,
  opensOnChange,
  questionField,
  questionFieldOfKey,
  questionKey,
  questionName,
  summarizeObservations,
  withoutOrphans,
  withCompleteObservations,
  withRowIds,
} from '../../../packages/shared/src/question-observations.ts';
import { unusedPhotoFiles } from '../src/reports/report-rules.ts';

const check = (id: string, extra: object = {}) => ({ id, type: 'check', label: id, ...extra });

function serviceForm(children: unknown[]) {
  return formDefinitionSchema.parse({
    code: 'test_form',
    version: 1,
    report: [],
    serviceObservations: true,
    sections: [{ id: 'main', title: 'Principal', children }],
  });
}

function itemsForm(children: unknown[]) {
  return formDefinitionSchema.parse({
    code: 'test_items',
    version: 1,
    report: [],
    serviceObservations: true,
    sections: [],
    items: {
      id: 'units',
      title: 'Equipos',
      addLabel: 'Agregar equipo',
      keyLabel: 'Número',
      sections: [{ id: 'unit', title: 'Equipo', children }],
    },
  });
}

const listNode = (children: unknown[]) => ({
  id: 'devices',
  type: 'list',
  label: 'Dispositivos',
  addLabel: 'Agregar dispositivo',
  children,
});

const x = { status: 'x' };
const ok = { status: 'ok' };

function observation(question: string, extra: object = {}) {
  return {
    question,
    observation: 'Fuga en la válvula',
    classification: 'critical_deficiency',
    status: 'open',
    photos: [],
    ...extra,
  };
}

const yesNo = (observeOn?: 'no') => ({
  id: 'pump_approved',
  type: 'yes_no',
  label: 'Aprobada',
  ...(observeOn ? { observeOn } : {}),
});

describe('fails', () => {
  const form = serviceForm([check('pressure'), yesNo('no')]);
  const [pressure, approved] = form.sections[0].children as never[];

  test('a check fails only with X', () => {
    assert.equal(fails(pressure, { status: 'x' }), true);
    assert.equal(fails(pressure, { status: 'x', value: 12 }), true);
    assert.equal(fails(pressure, { status: 'ok' }), false);
    assert.equal(fails(pressure, { status: 'na' }), false);
    assert.equal(fails(pressure, undefined), false);
  });

  test('a yes/no fails with No only when it is observed on No', () => {
    assert.equal(fails(approved, 'no'), true);
    assert.equal(fails(approved, 'yes'), false);
    const plain = serviceForm([yesNo()]).sections[0].children[0] as never;
    assert.equal(fails(plain, 'no'), false);
  });
});

test('opensOnChange is true only when the answer starts failing', () => {
  const field = serviceForm([check('pressure')]).sections[0].children[0] as never;
  assert.equal(opensOnChange(field, undefined, x), true);
  assert.equal(opensOnChange(field, x, x), false);
  assert.equal(opensOnChange(field, x, ok), false);
  assert.equal(opensOnChange(field, ok, x), true);
});

describe('questionKey', () => {
  test('a top-level field gives its id', () => {
    const form = serviceForm([{ id: 'group', type: 'group', children: [check('diesel')] }]);
    assert.equal(questionKey('diesel', {}, form), 'diesel');
  });

  test('an items field uses the entry key', () => {
    const form = itemsForm([check('pressure')]);
    const values = { units: [{ key: 'U-1' }, { key: 'U-2' }] };
    assert.equal(questionKey('units.1.pressure', values, form), 'units:U-2:pressure');
    assert.equal(questionKey('units.0.pressure', { units: [{}] }, form), undefined);
  });

  test('a key resolves to its field without checking visibility or failure', () => {
    const form = itemsForm([check('pressure'), listNode([check('status')])]);
    const values = { units: [{ key: 'U-1', devices: [{ row_id: 'r1' }] }] };
    assert.equal(questionFieldOfKey('units:U-1:pressure', values, form)?.label, 'pressure');
    assert.equal(questionFieldOfKey('units:U-1:devices:r1:status', values, form)?.label, 'status');
    assert.equal(questionFieldOfKey('units:U-2:pressure', values, form), undefined);
    assert.equal(questionFieldOfKey('missing', values, form), undefined);
  });

  test('a list field uses the row id', () => {
    const form = serviceForm([listNode([check('status')])]);
    const values = { devices: [{ row_id: 'r1' }] };
    assert.equal(questionKey('devices.0.status', values, form), 'devices:r1:status');
  });

  test('a list row without row_id gives undefined', () => {
    const form = serviceForm([listNode([check('status')])]);
    assert.equal(questionKey('devices.0.status', { devices: [{}] }, form), undefined);
    assert.equal(questionKey('devices.3.status', { devices: [] }, form), undefined);
    assert.equal(questionKey('unknown', {}, form), undefined);
  });

  test('a list inside an item combines both', () => {
    const form = itemsForm([listNode([check('status')])]);
    const values = { units: [{ key: 'U-1', devices: [{ row_id: 'r9' }] }] };
    const key = questionKey('units.0.devices.0.status', values, form);
    assert.equal(key, 'units:U-1:devices:r9:status');
    assert.equal(questionName(key as string, values, form), 'units.0.devices.0.status');
  });
});

test('keys survive deleting an earlier row', () => {
  const form = serviceForm([listNode([check('status')])]);
  const before = { devices: [{ row_id: 'r1' }, { row_id: 'r2', status: x }] };
  const key = questionKey('devices.1.status', before, form);
  assert.equal(key, 'devices:r2:status');
  const after = { devices: [{ row_id: 'r2', status: x }] };
  assert.equal(questionName('devices:r2:status', after, form), 'devices.0.status');
  assert.equal(questionName('devices:r1:status', after, form), undefined);
});

test('questionName finds an item even when its key has a colon', () => {
  const form = itemsForm([check('pressure')]);
  const values = { units: [{ key: 'A' }, { key: 'A:B' }] };
  assert.equal(questionName('units:A:B:pressure', values, form), 'units.1.pressure');
  assert.equal(questionName('units:A:pressure', values, form), 'units.0.pressure');
});

test('entriesOf lists the observations of one question with their index', () => {
  const values = {
    [questionObservationsKey]: [observation('a'), observation('b'), observation('a')],
  };
  assert.deepEqual(
    entriesOf(values, 'a').map((item) => item.index),
    [0, 2],
  );
  assert.deepEqual(entriesOf({}, 'a'), []);
});

test('blank and incomplete entries', () => {
  assert.equal(isBlank({ question: 'a', photos: [] }), true);
  assert.equal(isBlank({ question: 'a', observation: '  ' }), true);
  assert.equal(isBlank({ question: 'a', photos: [{ uri: 'file:///p.jpg' }] }), false);
  assert.equal(isIncomplete({ question: 'a' }), false);
  assert.equal(isIncomplete({ question: 'a', observation: 'Fuga' }), true);
  assert.equal(isIncomplete({ question: 'a', classification: 'impairment' }), true);
  assert.equal(isIncomplete(observation('a')), false);
  assert.equal(isIncomplete(observation('a', { status: undefined })), true);
});

describe('hidden questions lose their observations', () => {
  const form = serviceForm([
    { id: 'has_pump', type: 'yes_no', label: 'Bomba' },
    check('pressure', { visibleWhen: { field: 'has_pump', equals: 'yes' } }),
    check('valve'),
    listNode([check('status')]),
  ]);

  test('a field hidden by visibleWhen', () => {
    const values = {
      has_pump: 'no',
      pressure: x,
      [questionObservationsKey]: [observation('pressure')],
    };
    assert.deepEqual(visibleValues(form, values)[questionObservationsKey], []);
  });

  test('an answer changed to OK', () => {
    const values = { valve: ok, [questionObservationsKey]: [observation('valve')] };
    assert.deepEqual(visibleValues(form, values)[questionObservationsKey], []);
  });

  test('a still failing visible question keeps them', () => {
    const values = {
      has_pump: 'yes',
      pressure: x,
      valve: x,
      devices: [{ row_id: 'r1', status: x }],
      [questionObservationsKey]: [
        observation('pressure'),
        observation('valve'),
        observation('devices:r1:status'),
        observation('devices:r2:status'),
        observation(''),
        { observation: 'Sin pregunta' },
      ],
    };
    assert.deepEqual(
      (visibleValues(form, values)[questionObservationsKey] as { question: string }[]).map(
        (entry) => entry.question,
      ),
      ['pressure', 'valve', 'devices:r1:status'],
    );
  });

  test('saved values drop blank observations of failing questions', () => {
    const values = {
      valve: x,
      [questionObservationsKey]: [
        { question: 'valve', observation: '', classification: '', photos: [] },
        observation('valve'),
      ],
    };
    assert.deepEqual(visibleValues(form, values)[questionObservationsKey], [observation('valve')]);
  });

  test('a disabled item section drops them', () => {
    const items = formDefinitionSchema.parse({
      code: 'test_items',
      version: 1,
      report: [],
      serviceObservations: true,
      sections: [],
      items: {
        id: 'units',
        title: 'Equipos',
        addLabel: 'Agregar equipo',
        serviceType: {
          options: [
            { value: 'weekly', label: 'Semanal', sections: ['weekly'] },
            { value: 'annual', label: 'Anual', sections: ['weekly', 'annual'] },
          ],
        },
        sections: [
          { id: 'weekly', title: 'Semanal', children: [check('valve')] },
          { id: 'annual', title: 'Anual', children: [check('flow')] },
        ],
      },
    });
    const values = {
      units: [{ key: '1', service_type: 'weekly', valve: x, flow: x }],
      [questionObservationsKey]: [observation('units:1:valve'), observation('units:1:flow')],
    };
    assert.deepEqual(
      (
        keepQuestionObservations(items, values)[questionObservationsKey] as { question: string }[]
      ).map((entry) => entry.question),
      ['units:1:valve'],
    );
  });
});

test('removed entries free their photos', () => {
  const form = serviceForm([check('valve'), check('pressure')]);
  const kept = 'file:///photos/kept.jpg';
  const removed = 'file:///photos/removed.jpg';
  const values = {
    valve: ok,
    pressure: x,
    [questionObservationsKey]: [
      observation('valve', { photos: [{ uri: removed }] }),
      observation('pressure', { photos: [{ uri: kept }] }),
    ],
  };
  assert.deepEqual(unusedPhotoFiles([kept, removed], [values]), []);
  assert.deepEqual(unusedPhotoFiles([kept, removed], [visibleValues(form, values)]), [removed]);
});

describe('missingRequired lists incomplete question observations', () => {
  const form = serviceForm([check('valve'), check('pressure')]);

  test('an entry with text and no classification', () => {
    const values = {
      valve: x,
      pressure: ok,
      [questionObservationsKey]: [observation('valve', { classification: undefined })],
    };
    assert.deepEqual(missingRequired(form, values), [
      `${questionObservationsKey}.0.classification`,
    ]);
  });

  test('an entry with text and no status', () => {
    const values = {
      valve: x,
      pressure: ok,
      [questionObservationsKey]: [observation('valve', { status: undefined })],
    };
    assert.deepEqual(missingRequired(form, values), [`${questionObservationsKey}.0.status`]);
  });

  test('a blank entry is not reported', () => {
    const values = {
      valve: x,
      pressure: x,
      [questionObservationsKey]: [
        { question: 'valve', photos: [] },
        observation('pressure', { observation: '' }),
      ],
    };
    assert.deepEqual(missingRequired(form, values), [`${questionObservationsKey}.1.observation`]);
  });

  test('an entry of a question that no longer fails is not reported', () => {
    const values = {
      valve: ok,
      pressure: ok,
      [questionObservationsKey]: [observation('valve', { observation: '' })],
    };
    assert.deepEqual(missingRequired(form, values), []);
  });

  test('a form without the node is unaffected', () => {
    const plain = formDefinitionSchema.parse({
      code: 'test_admin',
      version: 1,
      report: [],
      sections: [{ id: 'main', title: 'Principal', children: [check('valve')] }],
    });
    const values = {
      valve: x,
      [questionObservationsKey]: [observation('valve', { classification: undefined })],
    };
    assert.deepEqual(missingRequired(plain, values), []);
  });
});

describe('observedQuestionName', () => {
  test('a missing observation field resolves to its question', () => {
    const form = serviceForm([check('valve'), check('pressure')]);
    const values = {
      valve: x,
      pressure: x,
      [questionObservationsKey]: [observation('valve'), observation('pressure')],
    };
    assert.equal(
      observedQuestionName(`${questionObservationsKey}.1.classification`, values, form),
      'pressure',
    );
  });

  test('a question inside an item and a list row resolves to its full name', () => {
    const form = itemsForm([listNode([check('status')])]);
    const values = {
      units: [
        { key: 'U-1', devices: [] },
        { key: 'U-2', devices: [{ row_id: 'r1' }, { row_id: 'r2', status: x }] },
      ],
      [questionObservationsKey]: [observation('units:U-2:devices:r2:status')],
    };
    assert.equal(
      observedQuestionName(`${questionObservationsKey}.0.observation`, values, form),
      'units.1.devices.1.status',
    );
  });

  test('other ids and unknown questions give nothing', () => {
    const form = serviceForm([check('valve')]);
    const values = {
      valve: x,
      [questionObservationsKey]: [observation('gone'), { observation: 'Sin pregunta' }],
    };
    assert.equal(observedQuestionName('valve', values, form), undefined);
    assert.equal(
      observedQuestionName(`${questionObservationsKey}.0.observation`, values, form),
      undefined,
    );
    assert.equal(
      observedQuestionName(`${questionObservationsKey}.1.observation`, values, form),
      undefined,
    );
    assert.equal(
      observedQuestionName(`${questionObservationsKey}.5.observation`, values, form),
      undefined,
    );
  });
});

describe('withRowIds', () => {
  const counter = () => {
    let count = 0;
    return () => `id-${++count}`;
  };

  test('adds ids only where missing, at the top level and inside items', () => {
    const form = serviceForm([listNode([check('status')])]);
    const values = { devices: [{ row_id: 'keep' }, { status: x }] };
    assert.deepEqual(withRowIds(form, values, counter()), {
      devices: [{ row_id: 'keep' }, { status: x, row_id: 'id-1' }],
    });
    const items = itemsForm([listNode([check('status')])]);
    const entries = { units: [{ key: 'U-1', devices: [{}, { row_id: 'r2' }] }] };
    assert.deepEqual(withRowIds(items, entries, counter()), {
      units: [{ key: 'U-1', devices: [{ row_id: 'id-1' }, { row_id: 'r2' }] }],
    });
  });

  test('is idempotent', () => {
    const inner = { ...listNode([check('inner')]), id: 'parts' };
    const form = serviceForm([listNode([check('status'), inner])]);
    const newId = counter();
    const once = withRowIds(form, { devices: [{ parts: [{}] }, {}] }, newId);
    assert.deepEqual(once, {
      devices: [{ parts: [{ row_id: 'id-1' }], row_id: 'id-2' }, { row_id: 'id-3' }],
    });
    const twice = withRowIds(form, once, newId);
    assert.deepEqual(twice, once);
    assert.equal(twice, once);
  });
});

test('row_id is not an answer', () => {
  assert.equal(hasAnswer({ row_id: 'r1' }), false);
  assert.equal(hasAnswer([{ row_id: 'r1' }]), false);
  assert.equal(hasAnswer([{ row_id: 'r1', status: ok }]), true);
  const form = serviceForm([listNode([check('status')])]);
  assert.equal(formProgress(form, { devices: [{ row_id: 'r1' }] }).answered, 0);
});

test('row ids added on load do not count as a change to signed answers', () => {
  const form = serviceForm([listNode([check('status')])]);
  const stored = { devices: [{ status: x }, { status: ok }] };
  const loaded = withRowIds(form, stored, () => 'new-id');
  assert.notDeepEqual(loaded, stored);
  assert.equal(sameAnswers(stored, visibleValues(form, loaded)), true);
  assert.equal(sameAnswers(stored, { devices: [{ status: x, row_id: 'r1' }] }), false);
});

describe('questionField', () => {
  test('questionField finds the field a name points to', () => {
    const form = itemsForm([listNode([check('status')])]);
    const values = { units: [{ key: 'U-1', devices: [{ row_id: 'r1' }] }] };
    assert.equal(questionField('units.0.devices.0.status', values, form)?.label, 'status');
    assert.equal(questionField('units.0.devices.4.status', values, form), undefined);
  });
});

describe('summarizeObservations', () => {
  test('nothing written', () => {
    assert.deepEqual(summarizeObservations([{ question: 'a' }]), {
      count: 0,
      severity: undefined,
      incomplete: false,
    });
  });

  test('the most severe classification wins and blank entries are not counted', () => {
    assert.deepEqual(
      summarizeObservations([
        observation('a', { classification: 'noncritical_deficiency' }),
        { question: 'a' },
        observation('a', { classification: 'impairment' }),
        observation('a'),
      ]),
      { count: 3, severity: 'impairment', incomplete: false },
    );
  });

  test('an incomplete entry marks the summary', () => {
    assert.deepEqual(summarizeObservations([observation('a', { classification: undefined })]), {
      count: 1,
      severity: undefined,
      incomplete: true,
    });
  });
});

test('removing an equipment removes the observations of its questions', () => {
  const form = itemsForm([check('pressure')]);
  const values = {
    units: [{ key: 'U-10' }, { key: 'A:B' }],
    [questionObservationsKey]: [
      observation('units:U-1:pressure'),
      observation('units:U-10:pressure'),
      observation('units:A:B:pressure'),
      { question: 'units:U-10:pressure' },
    ],
  };
  assert.deepEqual(
    (withoutOrphans(form, values) as { question: string }[]).map((entry) => entry.question),
    ['units:U-10:pressure', 'units:A:B:pressure', 'units:U-10:pressure'],
  );
  assert.deepEqual(withoutOrphans(form, {}), []);
});

test('an observation with only its location is not blank but is incomplete', () => {
  const entry = { question: 'a', location: 'Cuarto de bombas' };
  assert.equal(isBlank(entry), false);
  assert.equal(isIncomplete(entry), true);
  assert.equal(isBlank({ question: 'a', row_id: 'r1', photos: [] }), true);
});

test('a new observation carries every field so no stale value can fill it', () => {
  const entry = blankObservation(questionObservationFields, { question: 'a' });
  assert.deepEqual(
    Object.keys(entry).sort(),
    ['question', ...questionObservationFields.map((field) => field.id)].sort(),
  );
  assert.deepEqual(entry.photos, []);
  assert.equal(entry.observation, null);
  assert.equal(entry.question, 'a');
  assert.equal(isBlank(entry), true);
});

test('stored observations get the fields they are missing when the form opens', () => {
  const form = formDefinitionSchema.parse({
    code: 'report_form',
    version: 1,
    report: [],
    sections: [
      {
        id: 'observations',
        title: 'Observaciones',
        children: [{ type: 'observations', id: 'client_observations' }],
      },
    ],
  });
  const stored = {
    client_observations: [{ observation: 'Fuga', photos: [{ uri: 'file:///a.jpg' }] }, 'x'],
  };
  const completed = withCompleteObservations(form, stored);
  const [first, second] = completed.client_observations as Record<string, unknown>[];
  assert.equal(first.observation, 'Fuga');
  assert.deepEqual(first.photos, [{ uri: 'file:///a.jpg' }]);
  assert.equal(first.impact, null);
  assert.deepEqual(Object.keys(first).sort(), observationFields.map((field) => field.id).sort());
  assert.equal(second, 'x');
  assert.equal(sameAnswers(stored, completed), true);
});

test('question observations of a service form are completed too', () => {
  const form = serviceForm([check('a')]);
  const stored = {
    a: { status: 'x' },
    [questionObservationsKey]: [{ question: 'a', observation: 'Baja' }],
  };
  const [entry] = withCompleteObservations(form, stored)[questionObservationsKey] as Record<
    string,
    unknown
  >[];
  assert.equal(entry.question, 'a');
  assert.equal(entry.observation, 'Baja');
  assert.deepEqual(entry.photos, []);
  assert.equal(entry.classification, null);
});
