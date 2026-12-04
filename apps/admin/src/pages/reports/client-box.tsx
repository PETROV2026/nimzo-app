import Typography from '@mui/material/Typography';
import type { Json, Tables } from '@nimzo/shared';

import { DetailItem } from '@/components/detail-item';
import { Postbox } from '@/components/postbox';

type ReportSnapshot = {
  client?: Partial<Tables<'clients'>>;
  branch?: Partial<Tables<'branches'>>;
  system?: Partial<Tables<'systems'>> | null;
};

type Contact = {
  contact_name?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
};

function ContactLines({ contact }: { contact: Contact | undefined }) {
  const details = [contact?.contact_phone, contact?.contact_email].filter(Boolean).join(' · ');
  if (!contact?.contact_name && !details) return '—';
  return (
    <>
      {contact?.contact_name ?? '—'}
      {details && (
        <Typography variant="body2" color="text.secondary">
          {details}
        </Typography>
      )}
    </>
  );
}

export function ClientBox({ snapshot }: { snapshot: Json }) {
  const { client, branch, system } = snapshot as ReportSnapshot;
  const address = [branch?.address, branch?.city, branch?.state].filter(Boolean).join(', ');

  return (
    <Postbox title="Cliente">
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Datos como estaban cuando el técnico llenó el reporte.
      </Typography>
      <DetailItem label="Cliente">
        {client?.name ?? '—'}
        {client?.tax_id && (
          <Typography variant="body2" color="text.secondary">
            RFC {client.tax_id}
          </Typography>
        )}
      </DetailItem>
      <DetailItem label="Sucursal">{branch?.name ?? '—'}</DetailItem>
      <DetailItem label="Dirección">{address || '—'}</DetailItem>
      <DetailItem label="Contacto">
        <ContactLines contact={branch?.contact_name ? branch : client} />
      </DetailItem>
      <DetailItem label="Sistema">
        {system?.name ?? 'Sin sistema'}
        {system?.location && (
          <Typography variant="body2" color="text.secondary">
            {system.location}
          </Typography>
        )}
      </DetailItem>
    </Postbox>
  );
}
