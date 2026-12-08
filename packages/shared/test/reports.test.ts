import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatFolio, reportDocumentTitle, reportFileName } from '../src/report.ts';

test('folios are shown with six digits', () => {
  assert.equal(formatFolio(123), '000123');
  assert.equal(formatFolio(1), '000001');
  assert.equal(formatFolio(1234567), '1234567');
});

const pumpReport = {
  folio: 123,
  formName: 'Prueba de bomba contra incendio',
  formSubtitle: 'Anual',
  clientName: 'Hospital San Rafael (demo)',
};

test('the report file is named with the folio, the form and the client', () => {
  assert.equal(
    reportFileName(pumpReport),
    'Reporte de servicio 000123 - Prueba de bomba contra incendio (Anual) - Hospital San Rafael (demo).pdf',
  );
  assert.equal(
    reportDocumentTitle(pumpReport),
    'Reporte de servicio 000123 - Prueba de bomba contra incendio (Anual) - Hospital San Rafael (demo)',
  );
});

test('the file name leaves out what is missing', () => {
  assert.equal(
    reportFileName({ folio: 7, formName: 'Rociadores', formSubtitle: null, clientName: null }),
    'Reporte de servicio 000007 - Rociadores.pdf',
  );
  assert.equal(
    reportFileName({ folio: 7, formName: ' ', formSubtitle: null, clientName: '  ' }),
    'Reporte de servicio 000007.pdf',
  );
});

test('the file name drops characters that devices cannot store', () => {
  assert.equal(
    reportFileName({ ...pumpReport, clientName: 'Planta 2/3: "Norte" <A|B>?*' }),
    'Reporte de servicio 000123 - Prueba de bomba contra incendio (Anual) - Planta 2 3 Norte A B.pdf',
  );
});

test('very long names are shortened and keep the extension', () => {
  const name = reportFileName({ ...pumpReport, clientName: 'x'.repeat(300) });
  assert.ok(name.length <= 154);
  assert.ok(name.endsWith('x.pdf'));
  assert.ok(name.startsWith('Reporte de servicio 000123 - '));
});
