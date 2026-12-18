import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Constants } from '../src/database.types.ts';
import { subscriptionStatusLabels, subscriptionStatusSchema } from '../src/subscription.ts';

test('every stripe subscription status has a spanish label', () => {
  assert.deepEqual(subscriptionStatusSchema.options, [
    ...Constants.public.Enums.subscription_status,
  ]);
  assert.deepEqual(Object.keys(subscriptionStatusLabels), [
    ...Constants.public.Enums.subscription_status,
  ]);
  assert.equal(subscriptionStatusLabels.active, 'Activa');
  assert.equal(subscriptionStatusLabels.past_due, 'Pago pendiente');
  assert.equal(subscriptionStatusLabels.canceled, 'Cancelada');
});
