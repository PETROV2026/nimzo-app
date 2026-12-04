import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hideDelay, minVisibleMs, showAfterMs, slowAfterMs } from '../src/lib/loading-timing.ts';

test('a quick task never shows the overlay and a slow one waits a moment first', () => {
  assert.equal(showAfterMs, 400);
});

test('an overlay that was not shown hides at once', () => {
  assert.equal(hideDelay(null, 1000), 0);
});

test('a shown overlay stays long enough not to flicker', () => {
  assert.equal(minVisibleMs, 600);
  assert.equal(hideDelay(1000, 1200), 400);
  assert.equal(hideDelay(1000, 1600), 0);
  assert.equal(hideDelay(1000, 5000), 0);
});

test('a long wait asks to check the connection after eight seconds', () => {
  assert.equal(slowAfterMs, 8000);
});
