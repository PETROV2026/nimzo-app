import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  companyLogoFit,
  companyLogoProblem,
  companyLogoSourceProblem,
} from '../src/company-logo.ts';

const good = { type: 'image/png', bytes: 100_000, width: 600, height: 200 };

test('a png or webp logo that is light and big enough has no problem', () => {
  assert.equal(companyLogoProblem(good), null);
  assert.equal(companyLogoProblem({ ...good, type: 'image/webp' }), null);
});

test('other image types are rejected', () => {
  assert.equal(
    companyLogoProblem({ ...good, type: 'image/jpeg' }),
    'El archivo debe estar en formato PNG o WebP.',
  );
});

test('logos over 512 KB are rejected', () => {
  assert.match(companyLogoProblem({ ...good, bytes: 524_289 }) ?? '', /512 KB/);
});

test('logos under 300 px on their longest side are rejected', () => {
  assert.match(companyLogoProblem({ ...good, width: 299, height: 120 }) ?? '', /300 px/);
  assert.equal(companyLogoProblem({ ...good, width: 120, height: 300 }), null);
});

test('a jpg, png, webp or heic image can be chosen as the logo source', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']) {
    assert.equal(companyLogoSourceProblem({ type, width: 800, height: 400 }), null);
  }
});

test('a source that is not an image the app can convert is rejected', () => {
  assert.equal(
    companyLogoSourceProblem({ type: 'image/gif', width: 800, height: 400 }),
    'Selecciona una imagen en formato PNG, JPG o WebP.',
  );
});

test('a source under 300 px on its longest side is rejected', () => {
  assert.match(
    companyLogoSourceProblem({ type: 'image/jpeg', width: 299, height: 100 }) ?? '',
    /300 px/,
  );
});

test('a large source is scaled down to 1000 px on its longest side, keeping its shape', () => {
  assert.deepEqual(companyLogoFit(4000, 1000), { width: 1000, height: 250 });
  assert.deepEqual(companyLogoFit(900, 3000), { width: 300, height: 1000 });
});

test('a source that already fits keeps its size', () => {
  assert.deepEqual(companyLogoFit(640, 320), { width: 640, height: 320 });
});
