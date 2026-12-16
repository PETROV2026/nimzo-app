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
    question_observations: [
      {
        question: 'valve',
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
  assert.ok(html.includes('<td class="num">1.1</td><td>Válvula abierta</td>'));
  assert.ok(html.includes('1.1 Válvula abierta'));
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

test('draws the pump performance chart with its runs and verdict', () => {
  const pumpForm = formDefinitionSchema.parse({
    code: 'demo_pump',
    version: 1,
    report: [],
    sections: [
      {
        id: 'plate',
        title: 'Datos del equipo',
        children: [
          { id: 'rated_flow', type: 'text', label: 'Flujo nominal', inputMode: 'decimal' },
          { id: 'rated_pressure', type: 'text', label: 'Presión nominal', inputMode: 'decimal' },
          { type: 'chart', id: 'curve', chart: 'pump_performance', label: 'Curva de desempeño' },
        ],
      },
    ],
  });
  const pumpHtml = reportPdfHtml({
    ...input,
    definition: pumpForm,
    answers: {
      rated_flow: 1000,
      rated_pressure: 100,
      performance_runs: {
        run_1: { flow_gpm: 0, suction_pressure: 10, discharge_pressure: 125 },
        run_2: { flow_gpm: 1000, suction_pressure: 10, discharge_pressure: 90 },
      },
    },
  });
  assert.ok(pumpHtml.includes('<h4>Curva de desempeño</h4>'));
  assert.ok(pumpHtml.includes('<svg'));
  assert.ok(pumpHtml.includes('Aceptación NFPA 25 (−5 %)'));
  assert.ok(pumpHtml.includes('<th>Punto de prueba</th>'));
  assert.ok(pumpHtml.includes('<td>0 %</td>'));
  assert.ok(pumpHtml.includes('<td class="minimum">'));
  assert.ok(pumpHtml.includes('No cumple'));
  assert.ok(pumpHtml.includes('Resultado sugerido: No aceptable'));
});

test('a table names its row column with rowHeader', () => {
  const tableForm = formDefinitionSchema.parse({
    code: 'demo_table',
    version: 1,
    report: [],
    sections: [
      {
        id: 'runs',
        title: 'Corridas',
        children: [
          {
            type: 'table',
            id: 'points',
            rowHeader: 'Punto de prueba',
            rows: [{ id: 'run_1', label: '0 %' }],
            columns: [{ id: 'flow', type: 'text', label: 'Flujo', unit: 'GPM' }],
          },
        ],
      },
    ],
  });
  const tableHtml = reportPdfHtml({ ...input, definition: tableForm, answers: {} });
  assert.ok(tableHtml.includes('<th>Punto de prueba</th><th>Flujo (GPM)</th>'));
});

test('a report changed after the supervisor signed says so above the signatures', () => {
  assert.ok(!html.includes('class="edited"'));
  const edited = reportPdfHtml({ ...input, editedAfterSigning: true });
  const notice = edited.indexOf(
    '<p class="edited">Este reporte se modificó después de que firmó el supervisor/cliente.</p>',
  );
  assert.ok(notice > -1);
  assert.ok(notice < edited.indexOf('<div class="signature-grid">'));
});

test('the signatures end without the sent banner', () => {
  assert.ok(!html.includes('Enviado el'));
  assert.ok(!html.includes('class="sealed"'));
});

test('the company logo goes alone at the top left, in a fixed box, above the technician', () => {
  const withLogo = reportPdfHtml({
    ...input,
    images: { ...input.images, logo: 'data:image/webp;base64,AAAA' },
  });
  const header = withLogo.slice(
    withLogo.indexOf('<header class="brand">'),
    withLogo.indexOf('</header>'),
  );
  const logoAt = header.indexOf('<div class="brand-logo"><img src="data:image/webp;base64,AAAA"');
  const folioAt = header.indexOf('Folio 000091');
  const technicianAt = header.indexOf('Carlos Demo');
  assert.ok(logoAt > -1, 'the logo is in the header');
  assert.ok(
    logoAt < folioAt && folioAt < technicianAt,
    'logo and folio share the top row, the technician goes below',
  );
  assert.match(withLogo, /\.brand-logo \{[^}]*width: 220px;[^}]*height: 72px;/);
  assert.match(
    withLogo,
    /\.brand-logo img \{[^}]*object-fit: contain;[^}]*object-position: left center;/,
  );
});

test('without a logo the technician stays at the top left', () => {
  const header = html.slice(html.indexOf('<header class="brand">'), html.indexOf('</header>'));
  assert.ok(!header.includes('brand-logo'));
  assert.ok(header.indexOf('Carlos Demo') < header.indexOf('Folio 000091'));
});
