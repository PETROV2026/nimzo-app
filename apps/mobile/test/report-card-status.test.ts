import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reportCardStatus, reportRows } from '../src/reports/report-card-status.ts';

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
