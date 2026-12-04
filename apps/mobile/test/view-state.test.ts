import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  createViewState,
  entryIndexOf,
  itemsOpenKey,
  withoutIndex,
} from '../src/forms/view-state.ts';

describe('createViewState', () => {
  test('keeps values by key', () => {
    const store = createViewState();
    assert.equal(store.has('units:open'), false);
    store.set('units:open', 2);
    assert.equal(store.has('units:open'), true);
    assert.equal(store.get('units:open'), 2);
  });

  test('notifies only the listeners of the changed key until they unsubscribe', () => {
    const store = createViewState();
    const calls: string[] = [];
    const stop = store.subscribe('a', () => calls.push('a'));
    store.subscribe('b', () => calls.push('b'));
    store.set('a', 1);
    stop();
    store.set('a', 2);
    store.set('b', 1);
    assert.deepEqual(calls, ['a', 'b']);
  });

  test('does not notify when the value is the same', () => {
    const store = createViewState();
    let calls = 0;
    store.subscribe('a', () => (calls += 1));
    store.set('a', 1);
    store.set('a', 1);
    assert.equal(calls, 1);
  });
});

test('withoutIndex drops the removed index and shifts the later ones', () => {
  assert.deepEqual([...withoutIndex(new Set([0, 2, 3]), 2)].sort(), [0, 2]);
  assert.deepEqual([...withoutIndex(new Set([1]), 0)], [0]);
  assert.deepEqual([...withoutIndex(new Set<number>(), 0)], []);
});

test('entryIndexOf finds the equipment that holds a path', () => {
  assert.equal(entryIndexOf('units.3.valve', 'units'), 3);
  assert.equal(entryIndexOf('units.0.service_type', 'units'), 0);
  assert.equal(entryIndexOf('units.1.devices.0.status', 'units'), 1);
  assert.equal(entryIndexOf('units', 'units'), undefined);
  assert.equal(entryIndexOf('pressure', 'units'), undefined);
  assert.equal(entryIndexOf('other.1.valve', 'units'), undefined);
});

test('itemsOpenKey names the open equipment of an items node', () => {
  assert.equal(itemsOpenKey('units'), 'units:open');
});
