import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sheetColumns, sheetFields, sheetRows } from '../src/forms/field-sheet.ts';

const text = (id: string, extra = {}) => ({ id, type: 'text' as const, label: id, ...extra });
const date = (id: string) => ({ id, type: 'date' as const, label: id });
const time = (id: string) => ({ id, type: 'time' as const, label: id });
const select = (id: string) => ({
  id,
  type: 'select' as const,
  label: id,
  options: [{ value: 'a', label: 'A' }],
});

test('short fields fit the sheet', () => {
  const nodes = [text('place'), date('day'), time('arrival'), select('month')];
  assert.deepEqual(
    sheetFields(nodes)?.map((field) => field.id),
    ['place', 'day', 'arrival', 'month'],
  );
});

test('a multiline text keeps the regular layout', () => {
  assert.equal(sheetFields([text('place'), text('notes', { multiline: true })]), null);
});

test('a node that is not a short field keeps the regular layout', () => {
  assert.equal(sheetFields([text('place'), { id: 'ok', type: 'check', label: 'ok' }]), null);
});

test('an empty list has no sheet', () => {
  assert.equal(sheetFields([]), null);
});

test('rows fill left to right', () => {
  assert.deepEqual(sheetRows(['a', 'b', 'c', 'd', 'e'], 2), [['a', 'b'], ['c', 'd'], ['e']]);
  assert.deepEqual(sheetRows(['a', 'b'], 1), [['a'], ['b']]);
});

test('two columns need room for a label beside each field', () => {
  assert.equal(sheetColumns(0), 1);
  assert.equal(sheetColumns(719), 1);
  assert.equal(sheetColumns(720), 2);
  assert.equal(sheetColumns(1200), 2);
});
