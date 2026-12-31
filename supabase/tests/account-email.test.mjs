import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  companyPaymentEmail,
  isFakeDomain,
  noticeEmail,
  paymentEmail,
  welcomeEmail,
} from '../functions/_shared/account-email.ts';

const billing = {
  price: 3500,
  bank: 'Banco Ficticio',
  beneficiary: 'Empresa de Prueba',
  clabe: '032180000118359719',
  whatsappUrl: 'https://wa.me/523312345678?text=Hola',
  contractUrl: 'https://panel.example.test/contratar',
};

test('fake demo domains are recognized', () => {
  assert.equal(isFakeDomain('demo@ejemplo.com'), true);
  assert.equal(isFakeDomain('demo@sub.example.org'), true);
  assert.equal(isFakeDomain('tecnico@correo.test'), false);
});

test('the welcome email links to the password page and says until when it is paid', () => {
  const email = welcomeEmail({
    fullName: 'Técnico Nuevo',
    activationUrl: 'https://panel.example.test/activar?token=abc',
    paidUntil: '2027-12-20',
  });
  assert.equal(email.subject, 'Bienvenido a Nimzo: crea tu contraseña');
  assert.ok(email.text.includes('Hola, Técnico Nuevo:'));
  assert.ok(email.text.includes('vigente hasta el 20 de diciembre de 2027'));
  assert.ok(email.text.includes('https://panel.example.test/activar?token=abc'));
  assert.ok(email.html.includes('href="https://panel.example.test/activar?token=abc"'));
});

test('the payment email gives the new date and the download page', () => {
  const email = paymentEmail({
    fullName: '',
    paidUntil: '2028-12-20',
    downloadUrl: 'https://panel.example.test/descargar',
  });
  assert.equal(email.subject, 'Registramos tu pago de Nimzo');
  assert.ok(email.text.startsWith('Hola:'));
  assert.ok(email.text.includes('vigente hasta el 20 de diciembre de 2028'));
  assert.ok(email.text.includes('https://panel.example.test/descargar'));
});

test('every notice repeats how to pay, with the company as the transfer concept', () => {
  for (const kind of ['due_30', 'due_7', 'expired', 'deactivated']) {
    const email = noticeEmail({ kind, fullName: 'Ana', companyName: 'Extintores Norte', paidUntil: '2027-12-20', billing });
    assert.ok(email.text.includes('$3,500.00'), kind);
    assert.ok(email.text.includes('Banco Ficticio'), kind);
    assert.ok(email.text.includes('Empresa de Prueba'), kind);
    assert.ok(email.text.includes('032180000118359719'), kind);
    assert.ok(email.text.includes('Concepto: Nimzo Extintores Norte'), kind);
    assert.ok(email.text.includes('https://wa.me/523312345678?text=Hola'), kind);
    assert.ok(email.html.includes('href="https://wa.me/523312345678?text=Hola"'), kind);
  }
});

test('each notice names the company and says what happens next', () => {
  const notice = (kind) =>
    noticeEmail({ kind, fullName: 'Ana', companyName: 'Extintores Norte', paidUntil: '2027-12-20', billing });
  assert.equal(notice('due_30').subject, 'La suscripción a Nimzo de Extintores Norte vence el 20 de diciembre de 2027');
  assert.equal(notice('due_7').subject, 'La suscripción a Nimzo de Extintores Norte vence el 20 de diciembre de 2027');
  assert.equal(notice('expired').subject, 'La suscripción a Nimzo de Extintores Norte venció');
  assert.ok(notice('expired').text.includes('seguirán activas hasta el 27 de diciembre de 2027'));
  assert.equal(notice('deactivated').subject, 'Las cuentas de Nimzo de Extintores Norte se desactivaron');
  assert.ok(notice('deactivated').text.includes('Los clientes, reportes y datos se conservan'));
});

test('the company contact gets the date and how many technicians are covered', () => {
  const email = companyPaymentEmail({
    companyName: 'Extintores Norte',
    paidUntil: '2027-12-20',
    activeTechnicians: 1,
    downloadUrl: 'https://panel.example.test/descargar',
  });
  assert.equal(email.subject, 'Registramos el pago de Nimzo de Extintores Norte');
  assert.ok(email.text.startsWith('Hola, Extintores Norte:'));
  assert.ok(email.text.includes('vigente hasta el 20 de diciembre de 2027 para su técnico activo'));
});

test('html escapes names', () => {
  const email = welcomeEmail({
    fullName: '<script>',
    activationUrl: 'https://panel.example.test/activar?token=a&b',
    paidUntil: '2027-12-20',
  });
  assert.ok(!email.html.includes('<script>'));
  assert.ok(email.html.includes('token=a&amp;b'));
});
