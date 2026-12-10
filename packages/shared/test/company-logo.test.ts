import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  companyLogoContentBox,
  companyLogoCropBox,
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

function canvas(width: number, height: number, background: [number, number, number, number]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set(background, i);
  const paint = (x0: number, y0: number, x1: number, y1: number, color: number[]) => {
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) pixels.set(color, (y * width + x) * 4);
  };
  return { pixels, paint };
}

test('a logo with a transparent margin is cropped to its content plus a small border', () => {
  const { pixels, paint } = canvas(400, 400, [0, 0, 0, 0]);
  paint(100, 150, 300, 250, [20, 40, 120, 255]);
  assert.deepEqual(companyLogoContentBox(pixels, 400, 400), {
    x: 96,
    y: 146,
    width: 208,
    height: 108,
  });
});

test('a logo on a plain light background is cropped too', () => {
  const { pixels, paint } = canvas(1000, 1000, [245, 245, 245, 255]);
  paint(260, 440, 740, 520, [20, 40, 120, 255]);
  const box = companyLogoContentBox(pixels, 1000, 1000);
  assert.ok(box);
  assert.ok(box.width <= 520 && box.height <= 100, JSON.stringify(box));
  assert.ok(box.x <= 260 && box.y <= 440 && box.x + box.width >= 740 && box.y + box.height >= 520);
});

test('slight noise in the background is not taken as content', () => {
  const { pixels, paint } = canvas(300, 300, [255, 255, 255, 255]);
  paint(10, 10, 12, 12, [250, 250, 250, 255]);
  paint(100, 100, 200, 160, [0, 0, 0, 255]);
  assert.deepEqual(companyLogoContentBox(pixels, 300, 300), {
    x: 96,
    y: 96,
    width: 108,
    height: 68,
  });
});

test('an image without a plain background is left as it is', () => {
  const { pixels, paint } = canvas(300, 300, [255, 255, 255, 255]);
  paint(0, 0, 150, 150, [200, 30, 30, 255]);
  paint(150, 150, 300, 300, [30, 30, 200, 255]);
  assert.equal(companyLogoContentBox(pixels, 300, 300), null);
});

test('a logo that already fills the image or an empty image is left as it is', () => {
  const full = canvas(300, 100, [0, 0, 0, 0]);
  full.paint(2, 2, 298, 98, [20, 40, 120, 255]);
  assert.equal(companyLogoContentBox(full.pixels, 300, 100), null);
  const empty = canvas(300, 100, [0, 0, 0, 0]);
  assert.equal(companyLogoContentBox(empty.pixels, 300, 100), null);
});

test('a box found on a smaller sample is scaled to the original, rounding outward', () => {
  assert.deepEqual(
    companyLogoCropBox(
      { x: 96, y: 146, width: 208, height: 108 },
      { width: 400, height: 400 },
      { width: 3000, height: 3000 },
    ),
    { x: 720, y: 1095, width: 1560, height: 810 },
  );
  assert.deepEqual(
    companyLogoCropBox(
      { x: 1, y: 1, width: 1, height: 1 },
      { width: 3, height: 3 },
      { width: 10, height: 10 },
    ),
    { x: 3, y: 3, width: 4, height: 4 },
  );
});

test('a scaled box never goes past the edges of the original', () => {
  assert.deepEqual(
    companyLogoCropBox(
      { x: 0, y: 0, width: 3, height: 2 },
      { width: 3, height: 3 },
      { width: 10, height: 10 },
    ),
    { x: 0, y: 0, width: 10, height: 7 },
  );
});
