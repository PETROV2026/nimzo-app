import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  emailBadge,
  emailCheckDue,
  emailStatusFromReply,
  maxEmailAttempts,
  nextEmailStep,
} from '../src/reports/report-email-rules.ts';

const now = Date.parse('2026-12-08T18:00:00Z');
const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

test('a delivered email needs nothing else', () => {
  assert.deepEqual(
    nextEmailStep({ status: 'sent', attempts: 1, lastAttemptAt: minutesAgo(1) }, now),
    { status: 'sent', attempts: 1, send: false },
  );
});

test('an email being sent right now is left alone', () => {
  assert.deepEqual(
    nextEmailStep({ status: 'sending', attempts: 2, lastAttemptAt: minutesAgo(1) }, now),
    { status: 'sending', attempts: 2, send: false },
  );
});

test('an attempt that stopped answering is sent again', () => {
  assert.deepEqual(
    nextEmailStep({ status: 'sending', attempts: 2, lastAttemptAt: minutesAgo(3) }, now),
    { status: 'sending', attempts: 2, send: true },
  );
});

test('a report the server never emailed is sent', () => {
  assert.deepEqual(nextEmailStep(null, now), { status: 'pending', attempts: 0, send: true });
});

test('a failed email is retried until the attempts run out', () => {
  assert.deepEqual(
    nextEmailStep(
      { status: 'failed', attempts: maxEmailAttempts - 1, lastAttemptAt: minutesAgo(10) },
      now,
    ),
    { status: 'failed', attempts: maxEmailAttempts - 1, send: true },
  );
  assert.deepEqual(
    nextEmailStep(
      { status: 'failed', attempts: maxEmailAttempts, lastAttemptAt: minutesAgo(10) },
      now,
    ),
    { status: 'failed', attempts: maxEmailAttempts, send: false },
  );
});

test('the reply of the email function becomes the local email status', () => {
  assert.equal(emailStatusFromReply(200, { status: 'sent' }), 'sent');
  assert.equal(emailStatusFromReply(409, { status: 'sending' }), 'sending');
  assert.equal(emailStatusFromReply(503, { status: 'failed' }), 'failed');
  assert.equal(emailStatusFromReply(502, null), 'failed');
  assert.equal(emailStatusFromReply(0, null), 'pending');
});

test('the history card says what happened to the email', () => {
  assert.deepEqual(emailBadge('sent', 1), { tone: 'ready', label: 'Correo enviado' });
  assert.deepEqual(emailBadge('sending', 1), { tone: 'waiting', label: 'Enviando correo' });
  assert.deepEqual(emailBadge('pending', 0), { tone: 'waiting', label: 'Correo pendiente' });
  assert.deepEqual(emailBadge('failed', 2), { tone: 'waiting', label: 'Correo pendiente' });
  assert.deepEqual(emailBadge('failed', maxEmailAttempts), {
    tone: 'todo',
    label: 'Correo no enviado',
  });
  assert.equal(emailBadge(null, 0), null);
});

test('emails are checked again only after a few minutes, unless forced', () => {
  assert.equal(emailCheckDue(null, now), true);
  assert.equal(emailCheckDue(now - 60_000, now), false);
  assert.equal(emailCheckDue(now - 6 * 60_000, now), true);
  assert.equal(emailCheckDue(now - 60_000, now, true), true);
});
