import assert from 'node:assert/strict';
import { test } from 'node:test';

import { centeredTop, revealOffset, revealTarget } from '../src/lib/keyboard-scroll.ts';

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

test('content that fits above the keyboard is revealed whole', () => {
  assert.equal(
    revealTarget({
      contentTop: 100,
      contentHeight: 300,
      fieldBottom: 250,
      viewport: 800,
      keyboard: 300,
      margin: 16,
    }),
    400,
  );
});

test('content taller than the space above the keyboard reveals the focused field', () => {
  assert.equal(
    revealTarget({
      contentTop: 32,
      contentHeight: 900,
      fieldBottom: 300,
      viewport: 800,
      keyboard: 300,
      margin: 16,
    }),
    300,
  );
});

test('without a focused field only content that fits is revealed', () => {
  assert.equal(
    revealTarget({
      contentTop: 32,
      contentHeight: 900,
      fieldBottom: null,
      viewport: 800,
      keyboard: 300,
      margin: 16,
    }),
    null,
  );
});
