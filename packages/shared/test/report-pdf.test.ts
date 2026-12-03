import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formDefinitionSchema } from '../src/form-definition.ts';
import { type ReportPdfInput, reportPdfHtml, reportPhotoPaths } from '../src/report-pdf.ts';

const definition = formDefinitionSchema.parse({
  code: 'demo_pdf',
  version: 1,
  report: [{ id: 'execution_date', type: 'date', label: 'Fecha de ejecución' }],
  serviceObservations: true,
  sections: [
    {
      id: 'main',
      title: 'Inspección',
      children: [
        { id: 'valve', type: 'check', label: 'Válvula abierta' },
        { id: 'other', type: 'checkbox', label: 'Otros' },
        {
          id: 'other_detail',
          type: 'text',
          label: 'Especificar otros',
          visibleWhen: { field: 'other', equals: true },
        },
      ],
    },
  ],
});

const photo = {
  path: 'tech/report/foto.jpg',
  takenAt: '2026-11-14T17:42:00.000Z',
  source: 'camera',
  latitude: 32.62453,
  longitude: -115.45238,
};

const input: ReportPdfInput = {
  definition,
  answers: {
    execution_date: '2026-11-14',
    valve: { status: 'x' },
    other: false,
    other_detail: 'no debe salir',
    service_observations: [
      {
        classification: 'critical_deficiency',
        observation: 'Batería <script>alert(1)</script>',
        photos: [photo],
      },
    ],
    comments: 'Cuarto de bombas limpio',
  },
  folio: '000091',
  formName: 'Bomba diésel',
  formSubtitle: 'Mensual',
  sentAt: '2026-11-14T19:52:00.000Z',
  signedAt: '2026-11-14T19:36:00.000Z',
  snapshot: { client: { name: 'Cliente Demo' }, branch: { name: 'Sucursal Sur' }, system: null },
  technician: { name: 'Carlos Demo', phone: '81 0000 0000', email: null },
  supervisorName: 'Sofía Ficticio',
  images: {
    logo: null,
    supervisorSignature: null,
    technicianSignature: null,
    photos: { 'tech/report/foto.jpg': 'https://example.com/foto.jpg?token=a&b' },
  },
};

const html = reportPdfHtml(input);

test('shows the folio, the result and numbered sections', () => {
  assert.ok(html.includes('Folio 000091'));
  assert.ok(html.includes('Opera con 1 deficiencia crítica'));
  assert.ok(html.includes('<td class="num">1.1</td>'));
  assert.ok(html.includes('Sección 2'));
  assert.ok(html.includes('Cuarto de bombas limpio'));
  assert.ok(html.includes('Sofía Ficticio'));
});

test('hides fields that were hidden in the form', () => {
  assert.ok(!html.includes('Especificar otros'));
  assert.ok(!html.includes('no debe salir'));
});

test('escapes what the technician typed', () => {
  assert.ok(html.includes('Batería &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>'));
});

test('shows photos with their place and never mentions the app', () => {
  assert.ok(html.includes('src="https://example.com/foto.jpg?token=a&amp;b"'));
  assert.ok(html.includes('32.62453, -115.45238'));
  assert.ok(!/nimzo/i.test(html));
});

test('finds every photo in the answers', () => {
  assert.deepEqual(reportPhotoPaths(input.answers, 'tech/report/'), ['tech/report/foto.jpg']);
  assert.deepEqual(
    reportPhotoPaths(
      {
        photos: [
          { takenAt: 'x', path: 'otro/reporte/foto.jpg' },
          { takenAt: 'x', uri: 'file:///foto.jpg' },
        ],
      },
      'tech/report/',
    ),
    [],
  );
});

test('splits a wide table into narrower ones that repeat the row names', () => {
  const columns = Array.from({ length: 18 }, (_, i) => ({
    id: `c${i + 1}`,
    type: 'text',
    label: `Columna ${i + 1}`,
  }));
  const wide = formDefinitionSchema.parse({
    code: 'wide_pdf',
    version: 1,
    report: [{ id: 'execution_date', type: 'date', label: 'Fecha de ejecución' }],
    sections: [
      {
        id: 'main',
        title: 'Lecturas',
        children: [
          { type: 'table', id: 'readings', columns, rows: [{ id: 'r1', label: 'Corrida 1' }] },
        ],
      },
    ],
  });
  const wideHtml = reportPdfHtml({ ...input, definition: wide, answers: {} });
  assert.equal(wideHtml.match(/<table class="grid">/g)?.length, 3);
  assert.equal(wideHtml.match(/Corrida 1/g)?.length, 3);
});
