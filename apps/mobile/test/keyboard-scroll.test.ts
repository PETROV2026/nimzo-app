import assert from 'node:assert/strict';
import { test } from 'node:test';

import { centeredTop, revealOffset } from '../src/lib/keyboard-scroll.ts';

test('content shorter than the screen is centered', () => {
  assert.equal(centeredTop(800, 400, 24), 200);
});

test('content taller than the screen starts at the minimum padding', () => {
  assert.equal(centeredTop(800, 900, 24), 24);
});

test('nothing scrolls when the keyboard leaves the content visible', () => {
  assert.equal(
    revealOffset({ contentBottom: 400, viewport: 800, keyboard: 300, scrollY: 0, margin: 16 }),
    null,
  );
});

test('the content scrolls just enough to show its bottom above the keyboard', () => {
  assert.equal(
    revealOffset({ contentBottom: 600, viewport: 800, keyboard: 300, scrollY: 0, margin: 16 }),
    116,
  );
});

test('content already scrolled into view stays where it is', () => {
  assert.equal(
    revealOffset({ contentBottom: 600, viewport: 800, keyboard: 300, scrollY: 200, margin: 16 }),
    null,
  );
});
