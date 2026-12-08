export type ReportEmailSnapshot = {
  client?: { name?: string | null; contact_email?: string | null } | null;
  branch?: {
    name?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    contact_email?: string | null;
  } | null;
};

export type ReportEmailInput = {
  folio: number;
  formName: string;
  formSubtitle: string | null;
  signedAt: string;
  snapshot: ReportEmailSnapshot;
  technician: { name: string; email: string | null; phone: string | null };
};

export type ReportRecipients = { to: string[]; cc: string[]; hasContact: boolean };

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const signedDate = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'long',
  timeZone: 'America/Mexico_City',
});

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

function isFakeDomain(email: string) {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return fakeDomains.some((fake) => domain === fake || domain.endsWith(`.${fake}`));
}

function address(value: string | null | undefined) {
  const clean = value?.trim().toLowerCase() ?? '';
  return emailPattern.test(clean) && !isFakeDomain(clean) ? clean : null;
}

function text(value: string | null | undefined) {
  return value?.trim() ?? '';
}

export function reportRecipients(
  snapshot: ReportEmailSnapshot,
  options: { copyAddress: string | null },
): ReportRecipients {
  const contact = address(snapshot.branch?.contact_email) ?? address(snapshot.client?.contact_email);
  const copy = address(options.copyAddress);
  if (!contact) return { to: copy ? [copy] : [], cc: [], hasContact: false };
  return { to: [contact], cc: copy && copy !== contact ? [copy] : [], hasContact: true };
}

export function reportEmailSender(fromAddress: string, technicianName: string) {
  const name = technicianName.replace(/["\\\r\n]/g, '').trim();
  return `"${name ? `${name} vía Nimzo` : 'Nimzo'}" <${fromAddress}>`;
}

function folioText(folio: number) {
  return String(folio).padStart(6, '0');
}

function fileText(text: string | null | undefined) {
  return (text ?? '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function reportAttachmentName(input: {
  folio: number;
  formName: string;
  formSubtitle: string | null;
  clientName: string | null | undefined;
}) {
  const form = fileText(input.formName);
  const parts = [
    `Reporte de servicio ${folioText(input.folio)}`,
    form && input.formSubtitle?.trim() ? `${form} (${fileText(input.formSubtitle)})` : form,
    fileText(input.clientName),
  ].filter(Boolean);
  return `${parts.join(' - ').slice(0, 150).trim()}.pdf`;
}

export function reportEmailContent(input: ReportEmailInput) {
  const folio = folioText(input.folio);
  const title = input.formSubtitle ? `${input.formName} · ${input.formSubtitle}` : input.formName;
  const client = text(input.snapshot.client?.name);
  const branch = text(input.snapshot.branch?.name);
  const place = [input.snapshot.branch?.address, input.snapshot.branch?.city, input.snapshot.branch?.state]
    .map(text)
    .filter(Boolean)
    .join(', ');
  const date = signedDate.format(new Date(input.signedAt));
  const technician = text(input.technician.name) || 'el técnico';
  const phone = text(input.technician.phone);

  const subject = [`Reporte de servicio ${folio}`, title, branch].filter(Boolean).join(' · ');

  const intro = `Se adjunta el reporte de servicio ${title}, firmado el ${date}.`;
  const rows: [string, string][] = [
    ['Folio', folio],
    ['Cliente', client],
    ['Sucursal', branch],
    ['Dirección', place],
    ['Técnico', phone ? `${technician} (${phone})` : technician],
  ].filter((row): row is [string, string] => row[1] !== '');
  const attachment = 'El reporte completo, con fotos y firmas, está en el archivo PDF adjunto.';
  const contact = input.technician.email
    ? `Si tiene dudas sobre el servicio, responda a este correo para comunicarse con ${technician}.`
    : `Si tiene dudas sobre el servicio, comuníquese con ${technician}.`;
  const footer = 'Este correo se envió con Nimzo.';

  const textBody = [
    intro,
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    attachment,
    contact,
    '',
    footer,
  ].join('\n');

  const cell = 'padding:6px 12px 6px 0;vertical-align:top;';
  const html = `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;padding:24px;background:#ffffff;">
<div style="max-width:560px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111111;">
<p style="margin:0 0 16px;">${escapeHtml(intro)}</p>
<table role="presentation" style="border-collapse:collapse;margin:0 0 16px;">
${rows
  .map(
    ([label, value]) =>
      `<tr><td style="${cell}color:#484349;">${escapeHtml(label)}</td><td style="${cell}font-weight:bold;">${escapeHtml(value)}</td></tr>`,
  )
  .join('\n')}
</table>
<p style="margin:0 0 8px;">${escapeHtml(attachment)}</p>
<p style="margin:0 0 24px;">${escapeHtml(contact)}</p>
<p style="margin:0;font-size:13px;color:#484349;">${escapeHtml(footer)}</p>
</div>
</body>
</html>`;

  return {
    subject,
    html,
    text: textBody,
    filename: reportAttachmentName({
      folio: input.folio,
      formName: input.formName,
      formSubtitle: input.formSubtitle,
      clientName: client,
    }),
  };
}

export function reportPdfPath(report: { technicianId: string; id: string }) {
  return `${report.technicianId}/${report.id}/report.pdf`;
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}
