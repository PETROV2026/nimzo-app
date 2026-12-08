import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createRowCache } from '../src/db/row-cache.ts';

type Row = { id: string; version: string; body: string };

function counted() {
  let built = 0;
  const cache = createRowCache<Row, { id: string; body: string }>(
    (row) => row.id,
    (row) => row.version,
    (row) => {
      built += 1;
      return { id: row.id, body: JSON.parse(row.body) as string };
    },
  );
  return { cache, built: () => built };
}

test('unchanged rows keep the same object and are not built again', () => {
  const { cache, built } = counted();
  const first = cache.map([
    { id: 'a', version: '1', body: '"uno"' },
    { id: 'b', version: '1', body: '"dos"' },
  ]);
  const second = cache.map([
    { id: 'a', version: '1', body: '"uno"' },
    { id: 'b', version: '2', body: '"dos editado"' },
  ]);
  assert.equal(second[0], first[0]);
  assert.notEqual(second[1], first[1]);
  assert.equal(second[1]?.body, 'dos editado');
  assert.equal(built(), 3);
});

test('rows that leave the list are forgotten', () => {
  const { cache, built } = counted();
  cache.map([{ id: 'a', version: '1', body: '"uno"' }]);
  cache.map([]);
  cache.map([{ id: 'a', version: '1', body: '"uno"' }]);
  assert.equal(built(), 2);
});

test('the order of the rows is kept', () => {
  const { cache } = counted();
  const rows = cache.map([
    { id: 'b', version: '1', body: '"dos"' },
    { id: 'a', version: '1', body: '"uno"' },
  ]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ['b', 'a'],
  );
});
