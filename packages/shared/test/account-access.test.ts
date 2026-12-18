import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  accountAccessError,
  appRelease,
  appReleaseFileProblem,
  appReleaseMaxBytes,
} from '../src/account-access.ts';

test('the android release lives at a fixed path in the private bucket', () => {
  assert.deepEqual(appRelease, {
    bucket: 'app-releases',
    path: 'android/nimzo.apk',
    fileName: 'Nimzo.apk',
    mimeType: 'application/vnd.android.package-archive',
  });
});

test('an expired or used activation link says how to get a new one', () => {
  for (const code of ['otp_expired', 'otp_disabled']) {
    assert.equal(
      accountAccessError(code),
      'El enlace ya venció o ya se usó. Escríbenos a soporte@petrovsci.com.mx para recibir uno nuevo.',
    );
  }
});

test('wrong credentials and inactive accounts have their own message', () => {
  assert.equal(
    accountAccessError('invalid_credentials'),
    'El correo o la contraseña no son correctos.',
  );
  assert.equal(
    accountAccessError('user_banned'),
    'Tu cuenta no está activa. Si tu suscripción venció, renuévala para volver a entrar.',
  );
  assert.equal(
    accountAccessError('inactive'),
    'Tu cuenta no está activa. Si tu suscripción venció, renuévala para volver a entrar.',
  );
});

test('a weak password repeats the password rule', () => {
  assert.equal(
    accountAccessError('weak_password'),
    'La contraseña es demasiado débil. Usa de 8 a 72 caracteres con mayúsculas, minúsculas y números.',
  );
});

test('anything else asks to try again', () => {
  assert.equal(
    accountAccessError(undefined),
    'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.',
  );
  assert.equal(
    accountAccessError('network'),
    'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.',
  );
});

test('a release must be an apk file up to 150 MB', () => {
  assert.equal(appReleaseMaxBytes, 157286400);
  assert.equal(appReleaseFileProblem({ name: 'app-release.apk', size: 88_185_781 }), null);
  assert.equal(appReleaseFileProblem({ name: 'Nimzo.APK', size: 1 }), null);
  assert.equal(
    appReleaseFileProblem({ name: 'app-release.aab', size: 1 }),
    'Selecciona el archivo .apk de la app. Los archivos .aab solo sirven para Google Play.',
  );
  assert.equal(
    appReleaseFileProblem({ name: 'notas.pdf', size: 1 }),
    'Selecciona el archivo .apk de la app.',
  );
  assert.equal(appReleaseFileProblem({ name: 'vacio.apk', size: 0 }), 'El archivo está vacío.');
  assert.equal(
    appReleaseFileProblem({ name: 'grande.apk', size: appReleaseMaxBytes + 1 }),
    'El archivo pesa más de 150 MB, el máximo que acepta el bucket.',
  );
});
