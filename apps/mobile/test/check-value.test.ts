import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkAnswer } from '../src/forms/check-value.ts';

test('a reading typed before choosing a status is saved with the status', () => {
  assert.deepEqual(checkAnswer('ok', '120', true), { status: 'ok', value: 120 });
  assert.deepEqual(checkAnswer('x', '7.5', true), { status: 'x', value: 7.5 });
});

test('without a reading only the status is saved', () => {
  assert.deepEqual(checkAnswer('ok', '', true), { status: 'ok' });
  assert.deepEqual(checkAnswer('x', '3.2', false), { status: 'x' });
});

test('not applicable never keeps a reading', () => {
  assert.deepEqual(checkAnswer('na', '120', true), { status: 'na' });
});

test('without a status nothing is saved, even with a reading', () => {
  assert.equal(checkAnswer(undefined, '120', true), undefined);
});
