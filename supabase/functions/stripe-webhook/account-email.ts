const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (char) => htmlEntities[char] ?? char);
}

const fakeDomains = ['ejemplo.com', 'example.com', 'example.org', 'example.net'];

export function isFakeDomain(email: string) {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return fakeDomains.some((fake) => domain === fake || domain.endsWith(`.${fake}`));
}

export type AccountEmailInput = {
  fullName: string;
  activationUrl: string;
  portalUrl: string | null;
  welcome: boolean;
};

export function accountEmailContent(input: AccountEmailInput) {
  const name = input.fullName.trim();
  const greeting = name ? `Hola, ${name}:` : 'Hola:';
  const subject = input.welcome ? 'Bienvenido a Nimzo: crea tu contraseña' : 'Tu suscripción a Nimzo está activa';
  const intro = input.welcome
    ? 'Recibimos el pago de tu suscripción anual a Nimzo. Tu cuenta ya está lista.'
    : 'Recibimos el pago de tu suscripción anual a Nimzo. Tu cuenta vuelve a estar activa, con todos tus datos.';
  const action = input.welcome
    ? 'Crea tu contraseña para entrar a la app. Al terminar podrás descargar Nimzo para Android.'
    : 'Si no recuerdas tu contraseña, crea una nueva. Al terminar podrás descargar Nimzo para Android.';
  const button = input.welcome ? 'Crear mi contraseña' : 'Crear una contraseña nueva';
  const expiry = 'El enlace funciona una sola vez durante 24 horas.';
  const portal = input.portalUrl
    ? `Para cambiar tu tarjeta o cancelar la renovación, entra a ${input.portalUrl} con este mismo correo.`
    : null;
  const footer = 'Si no pagaste una suscripción a Nimzo, ignora este correo.';

  const textBody = [
    greeting,
    '',
    intro,
    action,
    '',
    `${button}: ${input.activationUrl}`,
    expiry,
    ...(portal ? ['', portal] : []),
    '',
    footer,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#ffffff;">
<div style="max-width:560px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111111;">
<p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
<p style="margin:0 0 8px;">${escapeHtml(intro)}</p>
<p style="margin:0 0 24px;">${escapeHtml(action)}</p>
<p style="margin:0 0 8px;"><a href="${escapeHtml(input.activationUrl)}" style="display:inline-block;padding:14px 24px;background:#19827E;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:8px;">${escapeHtml(button)}</a></p>
<p style="margin:0 0 24px;font-size:13px;color:#484349;">${escapeHtml(expiry)}</p>
${portal ? `<p style="margin:0 0 24px;">${escapeHtml(portal)}</p>\n` : ''}<p style="margin:0;font-size:13px;color:#484349;">${escapeHtml(footer)}</p>
</div>
</body>
</html>`;

  return { subject, html, text: textBody };
}
