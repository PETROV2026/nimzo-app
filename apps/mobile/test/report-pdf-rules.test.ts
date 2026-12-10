import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dataUrl,
  imageMimeType,
  localPhotoSources,
  mapWithLimit,
  pdfPhotoMaxSide,
  pdfAnswers,
  pdfSource,
} from '../src/reports/report-pdf-rules.ts';

const folder = 'tech-1/report-1';

const answers = {
  photos: [
    { uri: 'file:///data/photos/a.jpg', takenAt: '2026-12-01T10:00:00Z' },
    { uri: 'file:///data/photos/b.png', takenAt: '2026-12-01T10:01:00Z' },
  ],
  items: [
    {
      evidence: [{ uri: 'file:///data/photos/a.jpg', takenAt: '2026-12-01T10:00:00Z' }],
      notes: 'Sin novedades',
    },
  ],
  remote: { uri: 'https://example.com/x.jpg', takenAt: '2026-12-01T10:02:00Z' },
};

test('local photos map to the path they have in the report folder, once each', () => {
  assert.deepEqual(localPhotoSources(answers, folder), [
    { path: 'tech-1/report-1/a.jpg', uri: 'file:///data/photos/a.jpg' },
    { path: 'tech-1/report-1/b.png', uri: 'file:///data/photos/b.png' },
  ]);
});

test('the answers printed in the PDF use bucket paths, like the sent report', () => {
  const printed = pdfAnswers(answers, folder) as typeof answers & {
    photos: { path: string }[];
  };
  assert.deepEqual(printed.photos[0], {
    takenAt: '2026-12-01T10:00:00Z',
    path: 'tech-1/report-1/a.jpg',
  });
  assert.deepEqual(printed.remote, answers.remote);
});

test('images keep their type in the data URL', () => {
  assert.equal(imageMimeType('file:///x/firma.png'), 'image/png');
  assert.equal(imageMimeType('file:///x/logo.webp'), 'image/webp');
  assert.equal(imageMimeType('file:///x/foto.jpg'), 'image/jpeg');
  assert.equal(imageMimeType('tech/report/foto.JPEG'), 'image/jpeg');
  assert.equal(dataUrl('image/png', 'iVBORw0'), 'data:image/png;base64,iVBORw0');
});

test('the PDF comes from the saved copy first, then the device, then the cloud', () => {
  assert.equal(pdfSource({ hasLocalCopy: true, isDemo: false, online: false }), 'saved-copy');
  assert.equal(pdfSource({ hasLocalCopy: false, isDemo: true, online: false }), 'device');
  assert.equal(pdfSource({ hasLocalCopy: false, isDemo: false, online: true }), 'cloud');
  assert.equal(pdfSource({ hasLocalCopy: false, isDemo: false, online: false }), 'offline');
});

test('PDF photos keep enough pixels to print at 300 dpi', () => {
  const printedWidthPx = 170;
  const needed = Math.ceil((printedWidthPx / 96) * 300);
  assert.ok(pdfPhotoMaxSide >= needed, `${pdfPhotoMaxSide} < ${needed}`);
  assert.ok(pdfPhotoMaxSide <= 800);
});

test('work runs a few items at a time and keeps the order', async () => {
  let running = 0;
  let peak = 0;
  const results = await mapWithLimit([30, 10, 20, 5, 15, 25], 3, async (delay, index) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, delay));
    running -= 1;
    return `${index}:${delay}`;
  });
  assert.deepEqual(results, ['0:30', '1:10', '2:20', '3:5', '4:15', '5:25']);
  assert.equal(peak, 3);
});

test('work over no items returns no results', async () => {
  assert.deepEqual(await mapWithLimit([], 3, async () => 'x'), []);
});
