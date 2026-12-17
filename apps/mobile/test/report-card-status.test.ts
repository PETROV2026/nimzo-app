import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dateLabel,
  folioLabel,
  reportCardStatus,
  reportRows,
} from '../src/reports/report-card-status.ts';

const signed = true;

test('a pending report is ready to send', () => {
  assert.deepEqual(reportCardStatus({ status: 'pending', hasTarget: true, missing: 0, signed }), {
    tone: 'ready',
    label: 'Listo para enviar',
  });
});

test('a draft without client and branch asks for them first', () => {
  assert.deepEqual(
    reportCardStatus({ status: 'draft', hasTarget: false, missing: 3, signed: false }),
    { tone: 'todo', label: 'Falta elegir cliente y sucursal' },
  );
});

test('a draft with missing answers says how many', () => {
  assert.deepEqual(
    reportCardStatus({ status: 'draft', hasTarget: true, missing: 4, signed: false }),
    { tone: 'todo', label: 'Faltan 4 campos' },
  );
  assert.equal(
    reportCardStatus({ status: 'draft', hasTarget: true, missing: 1, signed: false }).label,
    'Falta 1 campo',
  );
});

test('a complete draft without signatures asks for them', () => {
  assert.deepEqual(
    reportCardStatus({ status: 'draft', hasTarget: true, missing: 0, signed: false }),
    { tone: 'todo', label: 'Faltan las firmas' },
  );
});

test('a draft that only lacks the supervisor signature waits for it', () => {
  assert.deepEqual(
    reportCardStatus({
      status: 'draft',
      hasTarget: true,
      missing: 0,
      signed: false,
      awaitingSupervisor: true,
    }),
    { tone: 'waiting', label: 'Falta firma del supervisor/cliente' },
  );
});

test('a complete and signed draft is ready to finish', () => {
  assert.deepEqual(reportCardStatus({ status: 'draft', hasTarget: true, missing: 0, signed }), {
    tone: 'ready',
    label: 'Listo para terminar',
  });
});

test('reports are laid out in rows of the given number of columns', () => {
  assert.deepEqual(reportRows(['a', 'b', 'c'], 2), [['a', 'b'], ['c']]);
  assert.deepEqual(reportRows(['a', 'b'], 1), [['a'], ['b']]);
  assert.deepEqual(reportRows([], 2), []);
});

test('a pending report the server rejected asks for attention', () => {
  assert.deepEqual(
    reportCardStatus({ status: 'pending', hasTarget: true, missing: 0, signed, rejected: true }),
    { tone: 'todo', label: 'Rechazado por el servidor' },
  );
});

test('a sent report says it was sent', () => {
  assert.deepEqual(
    reportCardStatus({ status: 'sent', hasTarget: true, missing: 0, signed: false }),
    { tone: 'ready', label: 'Enviado' },
  );
});

test('only reports with a folio show it', () => {
  assert.equal(folioLabel({ folio: 123 }), 'Folio 000123');
  assert.equal(folioLabel({ folio: null }), '');
});

test('a sent report shows when it was sent', () => {
  const updatedAt = '2026-12-08T16:30:00.000Z';
  assert.match(dateLabel({ status: 'sent', updatedAt }), /^Enviado el .*2026/);
  assert.match(dateLabel({ status: 'draft', updatedAt }), /^Modificado el .*2026/);
});
