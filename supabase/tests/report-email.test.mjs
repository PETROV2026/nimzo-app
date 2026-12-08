import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  reportEmailContent,
  reportEmailSender,
  reportRecipients,
} from '../functions/send-report-email/report-email.ts';

const snapshot = {
  client: { name: 'Hospital Ejemplo (demo)', contact_email: 'cliente@ejemplo.com' },
  branch: {
    name: 'Sucursal Centro',
    address: 'Av. Ejemplo 123',
    city: 'Monterrey',
    state: 'Nuevo León',
    contact_email: 'sucursal@ejemplo.com',
  },
};

const input = {
  folio: 123,
  formName: 'Prueba de bomba contra incendio',
  formSubtitle: 'Anual',
  signedAt: '2026-12-01T22:30:00Z',
  snapshot,
  technician: { name: 'Técnico Ejemplo', email: 'tecnico@ejemplo.com', phone: '8112345678' },
};

describe('reportRecipients', () => {
  test('sends to the branch contact with copies to Nimzo and the technician', () => {
    assert.deepEqual(
      reportRecipients(snapshot, { technicianEmail: 'tecnico@ejemplo.com', copyAddress: 'copias@ejemplo.com' }),
      { to: ['sucursal@ejemplo.com'], cc: ['copias@ejemplo.com', 'tecnico@ejemplo.com'], hasContact: true },
    );
  });

  test('falls back to the client contact when the branch has no email', () => {
    const result = reportRecipients(
      { ...snapshot, branch: { ...snapshot.branch, contact_email: '  ' } },
      { technicianEmail: 'tecnico@ejemplo.com', copyAddress: 'copias@ejemplo.com' },
    );
    assert.deepEqual(result.to, ['cliente@ejemplo.com']);
    assert.equal(result.hasContact, true);
  });

  test('without a contact email the report goes only to the copies', () => {
    assert.deepEqual(
      reportRecipients(
        { client: { name: 'Sin correo' }, branch: { name: 'Sucursal', contact_email: null } },
        { technicianEmail: 'tecnico@ejemplo.com', copyAddress: 'copias@ejemplo.com' },
      ),
      { to: ['copias@ejemplo.com', 'tecnico@ejemplo.com'], cc: [], hasContact: false },
    );
  });

  test('skips addresses that are missing, invalid or repeated', () => {
    assert.deepEqual(
      reportRecipients(
        { branch: { contact_email: 'Tecnico@Ejemplo.com' } },
        { technicianEmail: 'tecnico@ejemplo.com', copyAddress: 'no-es-correo' },
      ),
      { to: ['tecnico@ejemplo.com'], cc: [], hasContact: true },
    );
  });

  test('with no address at all there is nobody to send to', () => {
    assert.deepEqual(reportRecipients({}, { technicianEmail: null, copyAddress: null }), {
      to: [],
      cc: [],
      hasContact: false,
    });
  });
});

describe('reportEmailSender', () => {
  test('names the technician next to the sending address', () => {
    assert.equal(
      reportEmailSender('reportes@ejemplo.com', 'Técnico Ejemplo'),
      '"Técnico Ejemplo vía Nimzo" <reportes@ejemplo.com>',
    );
  });

  test('drops characters that would break the header', () => {
    assert.equal(
      reportEmailSender('reportes@ejemplo.com', 'Ana "La" \\Técnica\r\n'),
      '"Ana La Técnica vía Nimzo" <reportes@ejemplo.com>',
    );
  });

  test('uses Nimzo alone when the technician has no name', () => {
    assert.equal(reportEmailSender('reportes@ejemplo.com', '  '), '"Nimzo" <reportes@ejemplo.com>');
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

  test('the attachment is named after the folio', () => {
    assert.equal(content.filename, 'reporte-000123.pdf');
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
