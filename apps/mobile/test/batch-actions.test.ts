import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  batchPlan,
  selectedLabel,
  sendRow,
  sendSummary,
  type BatchReport,
} from '../src/reports/batch-actions.ts';

const target = { client: { name: 'Cliente' }, branch: { name: 'Sucursal' }, system: null } as never;

function report(id: string, overrides: Partial<BatchReport> & { missing?: number } = {}) {
  const { missing = 0, ...rest } = overrides;
  return {
    report: {
      id,
      status: 'draft',
      clientId: 'c1',
      branchId: 'b1',
      snapshot: target,
      signatures: {
        supervisorName: '',
        supervisorSignature: null,
        technicianSignature: 'tech.png',
      },
      sendError: null,
      ...rest,
    } as BatchReport,
    missing,
  };
}

const signed = {
  supervisorName: 'Laura',
  supervisorSignature: 'sup.png',
  technicianSignature: 'tech.png',
};

function plan(items: ReturnType<typeof report>[], online = true) {
  const missing = new Map(items.map((item) => [item.report.id, item.missing]));
  return batchPlan(
    items.map((item) => item.report),
    (r) => missing.get(r.id) ?? 0,
    online,
  );
}

test('complete drafts without both signatures can be signed; finished ones can be sent', () => {
  const result = plan([
    report('a'),
    report('b', {
      signatures: { supervisorName: 'Laura', supervisorSignature: null, technicianSignature: null },
    }),
    report('c', { status: 'pending', signatures: signed }),
  ]);
  assert.deepEqual(result.signable, ['a', 'b']);
  assert.deepEqual(result.sendable, ['c']);
  assert.equal(result.summary, '2 por firmar · 1 listo para enviar');
  assert.equal(result.signProblem, null);
  assert.equal(result.sendProblem, null);
  assert.equal(result.note, null);
});

test('reports from different branches cannot be signed together', () => {
  const result = plan([report('a'), report('b', { branchId: 'b2' })]);
  assert.deepEqual(result.signable, ['a', 'b']);
  assert.equal(result.signProblem, 'Para firmar juntos, elige reportes de una misma sucursal.');
  assert.equal(result.note, 'Para firmar juntos, elige reportes de una misma sucursal.');
});

test('without a connection the finished reports cannot be sent', () => {
  const result = plan([report('c', { status: 'pending', signatures: signed })], false);
  assert.equal(
    result.sendProblem,
    'Sin conexión: los reportes se quedan en Pendientes hasta que haya internet.',
  );
});

test('reports ready to finish and rejected ones take no group action and the note says why', () => {
  const ready = report('r', { signatures: signed });
  const rejected = report('x', {
    status: 'pending',
    signatures: signed,
    sendError: 'Formato viejo',
  });
  assert.deepEqual(plan([ready]).signable, []);
  assert.deepEqual(plan([ready]).sendable, []);
  assert.equal(
    plan([ready]).note,
    'Los de «Listo para terminar» se terminan uno por uno, desde el reporte.',
  );
  assert.equal(
    plan([rejected]).note,
    'Los rechazados no se envían en grupo: ábrelos para ver la causa.',
  );
  assert.equal(
    plan([ready, rejected]).note,
    'Los de «Listo para terminar» se terminan desde el reporte, y los rechazados no se envían en grupo.',
  );
  assert.equal(plan([ready, rejected]).summary, 'Ninguno se puede firmar ni enviar desde aquí');
});

test('drafts still missing answers or the client are never signed', () => {
  const result = plan([report('m', { missing: 2 }), report('t', { snapshot: null })]);
  assert.deepEqual(result.signable, []);
});

test('plural forms in the summary and the selection count', () => {
  const result = plan([
    report('c1', { status: 'pending', signatures: signed }),
    report('c2', { status: 'pending', signatures: signed }),
  ]);
  assert.equal(result.summary, '2 listos para enviar');
  assert.equal(selectedLabel(1), '1 seleccionado');
  assert.equal(selectedLabel(3), '3 seleccionados');
  assert.equal(selectedLabel(0), 'Toca los reportes para seleccionarlos');
});

test('each send result becomes the text of its row', () => {
  assert.deepEqual(sendRow({ status: 'sent', folio: 845 }), {
    state: 'sent',
    detail: 'Folio 000845',
  });
  assert.deepEqual(sendRow({ status: 'retry' }), {
    state: 'failed',
    detail: 'No se pudo enviar: se queda en Pendientes',
  });
  assert.deepEqual(sendRow({ status: 'rejected', cause: 'Formato viejo' }), {
    state: 'failed',
    detail: 'Rechazado: ábrelo en Pendientes para ver la causa',
  });
  assert.deepEqual(sendRow({ status: 'unsynced' }), {
    state: 'failed',
    detail: 'No se pudo sincronizar su cliente',
  });
  assert.deepEqual(sendRow({ status: 'demo' }), {
    state: 'failed',
    detail: 'Reporte de prueba: no se envía',
  });
  assert.deepEqual(sendRow(null), { state: 'failed', detail: 'Ya no está en Pendientes' });
});

test('the summary counts the sent reports and the ones left behind', () => {
  assert.deepEqual(sendSummary({ sent: 4, failed: 0, stopped: 0 }), {
    title: '4 reportes enviados',
    detail: 'El correo de cada reporte sale solo al cliente de su sucursal.',
  });
  assert.deepEqual(sendSummary({ sent: 1, failed: 1, stopped: 0 }), {
    title: '1 reporte enviado',
    detail: '1 no se pudo enviar y se queda en Pendientes.',
  });
  assert.deepEqual(sendSummary({ sent: 0, failed: 2, stopped: 1 }), {
    title: 'No se envió ningún reporte',
    detail:
      '2 no se pudieron enviar y 1 no se envió porque detuviste el envío. Se quedan en Pendientes.',
  });
});
