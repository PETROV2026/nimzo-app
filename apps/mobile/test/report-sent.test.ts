import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  currentReportSent,
  dismissReportSent,
  reportSentAnnouncement,
  showReportSent,
  subscribeReportSent,
} from '../src/reports/report-sent.ts';

test('a sent report is shown with its folio until it is dismissed', () => {
  let calls = 0;
  const unsubscribe = subscribeReportSent(() => calls++);
  showReportSent(123);
  assert.equal(currentReportSent()?.folio, 123);
  dismissReportSent();
  assert.equal(currentReportSent(), null);
  assert.equal(calls, 2);
  unsubscribe();
  showReportSent(124);
  assert.equal(calls, 2);
  dismissReportSent();
});

test('sending another report shows the new folio as a new notice', () => {
  showReportSent(7);
  const first = currentReportSent();
  showReportSent(8);
  assert.equal(currentReportSent()?.folio, 8);
  assert.notEqual(currentReportSent()?.id, first?.id);
  dismissReportSent();
});

test('screen readers hear that the report was sent and its folio', () => {
  assert.equal(reportSentAnnouncement(123), 'Reporte enviado. Folio 000123.');
});
