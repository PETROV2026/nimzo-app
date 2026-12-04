import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeAnswer } from '../src/answer-format.ts';
import type { FormField } from '../src/form-definition.ts';

const text = (field: FormField, value: unknown, showUnit?: boolean) =>
  describeAnswer(field, value, showUnit);

test('empty answers are empty, except checkboxes that read Sí or No', () => {
  assert.deepEqual(text({ id: 'a', type: 'text', label: 'A' }, ''), { kind: 'empty' });
  assert.deepEqual(text({ id: 'b', type: 'checkbox', label: 'B' }, false), {
    kind: 'text',
    text: 'No',
  });
});

test('dates use the mexican format and do not move a day', () => {
  assert.deepEqual(text({ id: 'd', type: 'date', label: 'D' }, '2026-10-14'), {
    kind: 'text',
    text: '14 oct 2026',
  });
});

test('options show their label', () => {
  const field: FormField = {
    id: 'o',
    type: 'choice',
    label: 'O',
    options: [
      { value: 'horizontal', label: 'Horizontal' },
      { value: 'vertical', label: 'Vertical' },
    ],
  };
  assert.deepEqual(text(field, 'vertical'), { kind: 'text', text: 'Vertical' });
});

test('checks keep their status and the measured value with its unit', () => {
  const field: FormField = {
    id: 'c',
    type: 'check',
    label: 'C',
    measurement: { label: 'Valor', unit: 'PSI', inputMode: 'decimal' },
  };
  assert.deepEqual(text(field, { status: 'ok', value: 16.1 }), {
    kind: 'status',
    status: 'ok',
    measured: '16.1 PSI',
  });
  assert.deepEqual(text(field, { status: 'x', value: 20 }, false), {
    kind: 'status',
    status: 'x',
    measured: '20',
  });
});

test('yes or no answers', () => {
  assert.deepEqual(text({ id: 'y', type: 'yes_no', label: 'Y' }, 'yes'), {
    kind: 'yes_no',
    text: 'SÍ',
  });
});
