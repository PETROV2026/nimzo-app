import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addDays,
  clabeProblem,
  coveredYear,
  mexicoToday,
  subscriptionStage,
  subscriptionStageLabels,
  splitWhatsapp,
  whatsappCountries,
  whatsappLink,
  whatsappNumber,
  whatsappProblem,
} from '../src/subscription.ts';

test('adds days across months and years', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
});

test('a first payment covers one year from the payment date', () => {
  assert.deepEqual(coveredYear({ paidOn: '2026-12-21', currentPaidUntil: null }), {
    from: '2026-12-21',
    until: '2027-12-20',
  });
});

test('a renewal before the end or in the grace period keeps the anniversary', () => {
  assert.deepEqual(coveredYear({ paidOn: '2027-12-01', currentPaidUntil: '2027-12-20' }), {
    from: '2027-12-21',
    until: '2028-12-20',
  });
  assert.deepEqual(coveredYear({ paidOn: '2027-12-27', currentPaidUntil: '2027-12-20' }), {
    from: '2027-12-21',
    until: '2028-12-20',
  });
});

test('a payment after the grace period starts a new year on the payment date', () => {
  assert.deepEqual(coveredYear({ paidOn: '2027-12-28', currentPaidUntil: '2027-12-20' }), {
    from: '2027-12-28',
    until: '2028-12-27',
  });
});

test('a year that starts on february 29 ends on february 28', () => {
  assert.deepEqual(coveredYear({ paidOn: '2028-02-29', currentPaidUntil: null }), {
    from: '2028-02-29',
    until: '2029-02-28',
  });
});

test('the stage follows the days left until the paid-until date', () => {
  const paidUntil = '2027-12-20';
  assert.equal(subscriptionStage(paidUntil, '2027-11-19'), 'current');
  assert.equal(subscriptionStage(paidUntil, '2027-11-20'), 'due_30');
  assert.equal(subscriptionStage(paidUntil, '2027-12-12'), 'due_30');
  assert.equal(subscriptionStage(paidUntil, '2027-12-13'), 'due_7');
  assert.equal(subscriptionStage(paidUntil, '2027-12-20'), 'due_7');
  assert.equal(subscriptionStage(paidUntil, '2027-12-21'), 'expired');
  assert.equal(subscriptionStage(paidUntil, '2027-12-27'), 'expired');
  assert.equal(subscriptionStage(paidUntil, '2027-12-28'), 'deactivated');
});

test('every stage has a spanish label', () => {
  assert.deepEqual(subscriptionStageLabels, {
    current: 'Vigente',
    due_30: 'Vence pronto',
    due_7: 'Vence pronto',
    expired: 'Vencida, en periodo de gracia',
    deactivated: 'Desactivada por falta de pago',
  });
});

test('today is counted in mexico city time', () => {
  assert.equal(mexicoToday(new Date('2026-12-21T05:59:00Z')), '2026-12-20');
  assert.equal(mexicoToday(new Date('2026-12-21T06:00:00Z')), '2026-12-21');
});

test('a clabe needs 18 digits and a valid check digit', () => {
  assert.equal(clabeProblem('032180000118359719'), null);
  assert.equal(clabeProblem('032 180 00011835971 9'), null);
  assert.equal(clabeProblem('03218000011835971'), 'La CLABE debe tener 18 dígitos.');
  assert.equal(clabeProblem('03218000011835971A'), 'La CLABE debe tener 18 dígitos.');
  assert.equal(
    clabeProblem('032180000118359718'),
    'La CLABE no es válida. Revisa que la hayas copiado completa y sin errores.',
  );
});

test('a whatsapp number has 10 digits after its country code', () => {
  assert.equal(whatsappProblem('33 1234 5678'), null);
  assert.equal(
    whatsappProblem('331234567'),
    'El número de WhatsApp debe tener 10 dígitos, sin la lada del país.',
  );
});

test('whatsapp numbers are stored with their country code, mexico or the united states', () => {
  assert.deepEqual(
    whatsappCountries.map((country) => country.code),
    ['52', '1'],
  );
  assert.equal(whatsappNumber('52', '33 1234 5678'), '523312345678');
  assert.equal(whatsappNumber('1', '(305) 555-1234'), '13055551234');
  assert.deepEqual(splitWhatsapp('523312345678'), { countryCode: '52', local: '3312345678' });
  assert.deepEqual(splitWhatsapp('13055551234'), { countryCode: '1', local: '3055551234' });
  assert.deepEqual(splitWhatsapp(''), { countryCode: '52', local: '' });
});

test('the whatsapp link uses the stored country code', () => {
  assert.equal(
    whatsappLink('523312345678', 'Hola, envío mi comprobante'),
    'https://wa.me/523312345678?text=Hola%2C%20env%C3%ADo%20mi%20comprobante',
  );
  assert.equal(whatsappLink('13055551234', 'Hola'), 'https://wa.me/13055551234?text=Hola');
});
