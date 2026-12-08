import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { reportFileName, reportPdfFile } from '../../packages/shared/src/report.ts';
import {
  bytesToBase64,
  reportAttachmentName,
  reportEmailContent,
  reportEmailSender,
  reportPdfPath,
  reportRecipients,
} from '../functions/send-report-email/report-email.ts';

const snapshot = {
  client: { name: 'Hospital Ejemplo (demo)', contact_email: 'cliente@cliente.test' },
  branch: {
    name: 'Sucursal Centro',
    address: 'Av. Ejemplo 123',
    city: 'Monterrey',
    state: 'Nuevo León',
    contact_email: 'sucursal@cliente.test',
  },
};

const input = {
  folio: 123,
  formName: 'Prueba de bomba contra incendio',
  formSubtitle: 'Anual',
  signedAt: '2026-12-01T22:30:00Z',
  snapshot,
  technician: { name: 'Técnico Ejemplo', email: 'tecnico@nimzo.test', phone: '8112345678' },
};

describe('reportRecipients', () => {
  test('sends to the branch contact with a copy to Nimzo', () => {
    assert.deepEqual(reportRecipients(snapshot, { copyAddress: 'copias@nimzo.test' }), {
      to: ['sucursal@cliente.test'],
      cc: ['copias@nimzo.test'],
      hasContact: true,
    });
  });

  test('falls back to the client contact when the branch has no email', () => {
    const result = reportRecipients(
      { ...snapshot, branch: { ...snapshot.branch, contact_email: '  ' } },
      { copyAddress: 'copias@nimzo.test' },
    );
    assert.deepEqual(result.to, ['cliente@cliente.test']);
    assert.equal(result.hasContact, true);
  });

  test('without a contact email the report goes only to Nimzo', () => {
    assert.deepEqual(
      reportRecipients(
        { client: { name: 'Sin correo' }, branch: { name: 'Sucursal', contact_email: null } },
        { copyAddress: 'copias@nimzo.test' },
      ),
      { to: ['copias@nimzo.test'], cc: [], hasContact: false },
    );
  });

  test('skips addresses that are invalid or repeated', () => {
    assert.deepEqual(
      reportRecipients({ branch: { contact_email: 'Copias@Nimzo.test' } }, { copyAddress: 'copias@nimzo.test' }),
      { to: ['copias@nimzo.test'], cc: [], hasContact: true },
    );
    assert.deepEqual(
      reportRecipients({ branch: { contact_email: 'sucursal@cliente.test' } }, { copyAddress: 'no-es-correo' }),
      { to: ['sucursal@cliente.test'], cc: [], hasContact: true },
    );
  });

  test('never emails the fake domains used by the demo data', () => {
    for (const domain of ['ejemplo.com', 'example.com', 'Ejemplo.COM', 'sub.example.org']) {
      assert.deepEqual(
        reportRecipients(
          { branch: { contact_email: `sucursal@${domain}` }, client: { contact_email: `cliente@${domain}` } },
          { copyAddress: 'copias@nimzo.test' },
        ),
        { to: ['copias@nimzo.test'], cc: [], hasContact: false },
      );
    }
  });

  test('with no address at all there is nobody to send to', () => {
    assert.deepEqual(reportRecipients({}, { copyAddress: null }), {
      to: [],
      cc: [],
      hasContact: false,
    });
  });
});

describe('reportEmailSender', () => {
  test('names the technician next to the sending address', () => {
    assert.equal(
      reportEmailSender('reportes@nimzo.test', 'Técnico Ejemplo'),
      '"Técnico Ejemplo vía Nimzo" <reportes@nimzo.test>',
    );
  });

  test('drops characters that would break the header', () => {
    assert.equal(
      reportEmailSender('reportes@nimzo.test', 'Ana "La" \\Técnica\r\n'),
      '"Ana La Técnica vía Nimzo" <reportes@nimzo.test>',
    );
  });

  test('uses Nimzo alone when the technician has no name', () => {
    assert.equal(reportEmailSender('reportes@nimzo.test', '  '), '"Nimzo" <reportes@nimzo.test>');
  });
});

describe('reportEmailContent', () => {
  const content = reportEmailContent(input);

  test('the subject has the folio, the form and the branch', () => {
    assert.equal(
      content.subject,
      'Reporte de servicio 000123 · Prueba de bomba contra incendio · Anual · Sucursal Centro',
    );
  });

  test('the attachment has the same professional name as the shared PDF', () => {
    assert.equal(
      content.filename,
      'Reporte de servicio 000123 - Prueba de bomba contra incendio (Anual) - Hospital Ejemplo (demo).pdf',
    );
    for (const name of [
      { folio: 7, formName: 'Rociadores', formSubtitle: null, clientName: null },
      { folio: 1, formName: 'Bomba', formSubtitle: 'Anual', clientName: 'Planta 2/3: "Norte" <A|B>?*' },
      { folio: 1, formName: 'Bomba', formSubtitle: ' ', clientName: 'x'.repeat(300) },
    ]) {
      assert.equal(reportAttachmentName(name), reportFileName(name));
    }
  });

  test('the text names the client, the branch, the date in Mexico and the technician', () => {
    for (const part of [
      '000123',
      'Hospital Ejemplo (demo)',
      'Sucursal Centro',
      'Av. Ejemplo 123, Monterrey, Nuevo León',
      '1 de diciembre de 2026',
      'Técnico Ejemplo',
      '8112345678',
      'responda a este correo',
    ]) {
      assert.ok(content.text.includes(part), `text is missing ${part}`);
      assert.ok(content.html.includes(part), `html is missing ${part}`);
    }
  });

  test('without the technician email it does not ask to reply', () => {
    const other = reportEmailContent({
      ...input,
      technician: { name: 'Técnico Ejemplo', email: null, phone: null },
    });
    assert.ok(!other.text.includes('responda a este correo'));
    assert.ok(other.text.includes('comuníquese con Técnico Ejemplo.'));
  });

  test('escapes the catalog texts in the html', () => {
    const other = reportEmailContent({
      ...input,
      snapshot: { client: { name: '<script>alert(1)</script>' }, branch: { name: 'A & B' } },
    });
    assert.ok(!other.html.includes('<script>'));
    assert.ok(other.html.includes('&lt;script&gt;'));
    assert.ok(other.html.includes('A &amp; B'));
  });
});

describe('report PDF file', () => {
  test('lives in the report folder with the name the tablet uploads', () => {
    assert.equal(reportPdfFile, 'report.pdf');
    assert.equal(
      reportPdfPath({ technicianId: 'tech-1', id: 'report-1' }),
      `tech-1/report-1/${reportPdfFile}`,
    );
  });

  test('is encoded to base64 for the attachment', () => {
    const bytes = new Uint8Array(70000).map((_, index) => index % 256);
    assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString('base64'));
    assert.equal(bytesToBase64(new TextEncoder().encode('%PDF-1.7')), 'JVBERi0xLjc=');
  });
});
