import { addDays, graceDays } from './subscription-dates.ts';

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
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  return fakeDomains.some((fake) => domain === fake || domain.endsWith(`.${fake}`));
}

const longDate = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'UTC' });
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export function formatDate(date: string) {
  return longDate.format(new Date(`${date}T00:00:00Z`));
}

export type BillingInfo = {
  price: number;
  bank: string;
  beneficiary: string;
  clabe: string;
  whatsappUrl: string;
  contractUrl: string;
};

export type NoticeKind = 'due_30' | 'due_7' | 'expired' | 'deactivated';

export type AccountEmailContent = { subject: string; html: string; text: string };

type Block =
  | { kind: 'paragraph'; text: string }
  | { kind: 'button'; label: string; url: string }
  | { kind: 'details'; rows: [string, string][] }
  | { kind: 'small'; text: string };

function greeting(fullName: string) {
  const name = fullName.trim();
  return name ? `Hola, ${name}:` : 'Hola:';
}

const cell = 'padding:6px 12px 6px 0;vertical-align:top;';

function render(subject: string, fullName: string, blocks: Block[]): AccountEmailContent {
  const footer = 'Este correo se envió con Nimzo.';
  const text = [
    greeting(fullName),
    '',
    ...blocks.flatMap((block) => {
      if (block.kind === 'button') return [`${block.label}: ${block.url}`, ''];
      if (block.kind === 'details') return [...block.rows.map(([label, value]) => `${label}: ${value}`), ''];
      return [block.text, ''];
    }),
    footer,
  ].join('\n');

  const body = blocks
    .map((block) => {
      if (block.kind === 'paragraph') return `<p style="margin:0 0 16px;">${escapeHtml(block.text)}</p>`;
      if (block.kind === 'small') {
        return `<p style="margin:0 0 16px;font-size:13px;color:#484349;">${escapeHtml(block.text)}</p>`;
      }
      if (block.kind === 'button') {
        return `<p style="margin:0 0 16px;"><a href="${escapeHtml(block.url)}" style="display:inline-block;padding:14px 24px;background:#19827E;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:8px;">${escapeHtml(block.label)}</a></p>`;
      }
      return `<table role="presentation" style="border-collapse:collapse;margin:0 0 16px;">\n${block.rows
        .map(
          ([label, value]) =>
            `<tr><td style="${cell}color:#484349;">${escapeHtml(label)}</td><td style="${cell}font-weight:bold;">${escapeHtml(value)}</td></tr>`,
        )
        .join('\n')}\n</table>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#ffffff;">
<div style="max-width:560px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111111;">
<p style="margin:0 0 16px;">${escapeHtml(greeting(fullName))}</p>
${body}
<p style="margin:0;font-size:13px;color:#484349;">${escapeHtml(footer)}</p>
</div>
</body>
</html>`;

  return { subject, html, text };
}

export function welcomeEmail(input: { fullName: string; activationUrl: string; paidUntil: string }) {
  return render('Bienvenido a Nimzo: crea tu contraseña', input.fullName, [
    {
      kind: 'paragraph',
      text: `Registramos el pago de tu suscripción anual a Nimzo. Tu cuenta está lista y vigente hasta el ${formatDate(input.paidUntil)}.`,
    },
    {
      kind: 'paragraph',
      text: 'Crea tu contraseña para entrar a la app. Al terminar podrás descargar Nimzo para Android.',
    },
    { kind: 'button', label: 'Crear mi contraseña', url: input.activationUrl },
    { kind: 'small', text: 'El enlace funciona una sola vez durante 24 horas.' },
  ]);
}

export function paymentEmail(input: { fullName: string; paidUntil: string; downloadUrl: string }) {
  return render('Registramos tu pago de Nimzo', input.fullName, [
    {
      kind: 'paragraph',
      text: `Registramos el pago de tu suscripción anual a Nimzo. Ahora está vigente hasta el ${formatDate(input.paidUntil)}.`,
    },
    {
      kind: 'paragraph',
      text: 'Si tu cuenta estaba desactivada, ya puedes volver a entrar con tu correo y tu contraseña; tus datos se conservaron.',
    },
    { kind: 'button', label: 'Descargar la app', url: input.downloadUrl },
  ]);
}

export function companyPaymentEmail(input: {
  companyName: string;
  paidUntil: string;
  activeTechnicians: number;
  downloadUrl: string;
}) {
  const technicians =
    input.activeTechnicians === 1
      ? 'su técnico activo'
      : `sus ${input.activeTechnicians} técnicos activos`;
  return render(`Registramos el pago de Nimzo de ${input.companyName}`, input.companyName, [
    {
      kind: 'paragraph',
      text: `Registramos el pago de la suscripción anual a Nimzo de ${input.companyName}. Está vigente hasta el ${formatDate(input.paidUntil)} para ${technicians}.`,
    },
    {
      kind: 'paragraph',
      text: 'Cada técnico recibió un correo para entrar a la app. Los técnicos que agreguemos durante el año quedan cubiertos hasta la misma fecha, sin otro pago.',
    },
    { kind: 'button', label: 'Descargar la app', url: input.downloadUrl },
  ]);
}

function paymentBlocks(billing: BillingInfo, companyName: string): Block[] {
  return [
    {
      kind: 'paragraph',
      text: 'Para renovar, haz una transferencia SPEI desde la app de tu banco con estos datos:',
    },
    {
      kind: 'details',
      rows: [
        ['Monto', money.format(billing.price)],
        ['Banco', billing.bank],
        ['Beneficiario', billing.beneficiary],
        ['CLABE', billing.clabe],
        ['Concepto', `Nimzo ${companyName}`],
      ],
    },
    {
      kind: 'paragraph',
      text: 'Después manda el comprobante por WhatsApp. En cuanto registremos el pago te llegará un correo de confirmación.',
    },
    { kind: 'button', label: 'Enviar comprobante por WhatsApp', url: billing.whatsappUrl },
    { kind: 'small', text: `Los mismos datos están en ${billing.contractUrl}.` },
  ];
}

export function noticeEmail(input: {
  kind: NoticeKind;
  fullName: string;
  companyName: string;
  paidUntil: string;
  billing: BillingInfo;
}) {
  const date = formatDate(input.paidUntil);
  const lastDay = formatDate(addDays(input.paidUntil, graceDays));
  const company = input.companyName;
  const intro: Record<NoticeKind, { subject: string; text: string }> = {
    due_30: {
      subject: `La suscripción a Nimzo de ${company} vence el ${date}`,
      text: `La suscripción anual a Nimzo de ${company} vence el ${date}. Renuévala a tiempo para seguir usando la app sin interrupciones.`,
    },
    due_7: {
      subject: `La suscripción a Nimzo de ${company} vence el ${date}`,
      text: `La suscripción anual a Nimzo de ${company} vence en unos días, el ${date}. Renuévala para seguir usando la app sin interrupciones.`,
    },
    expired: {
      subject: `La suscripción a Nimzo de ${company} venció`,
      text: `La suscripción anual a Nimzo de ${company} venció el ${date}. Las cuentas de sus técnicos seguirán activas hasta el ${lastDay}; después se desactivarán hasta que registremos el pago.`,
    },
    deactivated: {
      subject: `Las cuentas de Nimzo de ${company} se desactivaron`,
      text: `La suscripción anual a Nimzo de ${company} venció el ${date} y las cuentas de sus técnicos se desactivaron. Los clientes, reportes y datos se conservan: en cuanto registremos el pago, las cuentas vuelven a activarse con todo.`,
    },
  };
  return render(intro[input.kind].subject, input.fullName, [
    { kind: 'paragraph', text: intro[input.kind].text },
    ...paymentBlocks(input.billing, company),
  ]);
}
