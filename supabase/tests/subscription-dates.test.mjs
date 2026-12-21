import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as shared from '../../packages/shared/src/subscription.ts';
import * as functions from '../functions/_shared/subscription-dates.ts';

const paidUntils = [null, '2027-12-20', '2028-02-28', '2028-02-29'];
const days = Array.from({ length: 80 }, (_, i) => shared.addDays('2027-11-01', i * 2));

test('the edge functions use the same subscription date rules as the apps', () => {
  assert.equal(functions.graceDays, shared.graceDays);
  for (const paidOn of days) {
    for (const currentPaidUntil of paidUntils) {
      assert.deepEqual(
        functions.coveredYear({ paidOn, currentPaidUntil }),
        shared.coveredYear({ paidOn, currentPaidUntil }),
      );
      if (currentPaidUntil) {
        assert.equal(
          functions.subscriptionStage(currentPaidUntil, paidOn),
          shared.subscriptionStage(currentPaidUntil, paidOn),
        );
      }
    }
  }
  const now = new Date('2026-12-21T05:30:00Z');
  assert.equal(functions.mexicoToday(now), shared.mexicoToday(now));
});
