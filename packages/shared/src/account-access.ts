import { supportEmail } from './support.ts';

export const appRelease = {
  bucket: 'app-releases',
  path: 'android/nimzo.apk',
  fileName: 'Nimzo.apk',
} as const;

const messages: Record<string, string> = {
  otp_expired: `El enlace ya venció o ya se usó. Escríbenos a ${supportEmail} para recibir uno nuevo.`,
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  inactive: 'Tu cuenta no está activa. Si tu suscripción venció, renuévala para volver a entrar.',
  weak_password:
    'La contraseña es demasiado débil. Usa de 8 a 72 caracteres con mayúsculas, minúsculas y números.',
};

const aliases: Record<string, string> = {
  otp_disabled: 'otp_expired',
  user_banned: 'inactive',
};

export function accountAccessError(code: string | undefined) {
  const key = code ? (aliases[code] ?? code) : '';
  return messages[key] ?? 'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.';
}
