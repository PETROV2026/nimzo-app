import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dataUrl,
  imageMimeType,
  localPhotoSources,
  pdfAnswers,
  pdfSource,
  reportPdfName,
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

test('the shared file is named after the folio and the client', () => {
  assert.equal(
    reportPdfName(123, 'Hospital Ejemplo (demo)'),
    'Reporte 000123 - Hospital Ejemplo (demo).pdf',
  );
  assert.equal(reportPdfName(7, null), 'Reporte 000007.pdf');
  assert.equal(reportPdfName(7, '  '), 'Reporte 000007.pdf');
});

test('the file name drops characters Android cannot store', () => {
  assert.equal(
    reportPdfName(1, 'Planta 2/3: "Norte" <A|B>?*'),
    'Reporte 000001 - Planta 2 3 Norte A B.pdf',
  );
});

test('very long client names are shortened', () => {
  const name = reportPdfName(1, 'x'.repeat(300));
  assert.ok(name.length <= 124);
  assert.ok(name.endsWith('.pdf'));
});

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
