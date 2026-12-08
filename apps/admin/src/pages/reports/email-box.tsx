import SendOutlined from '@mui/icons-material/SendOutlined';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import {
  type ReportDelivery,
  type ReportDeliveryStatus,
  reportDeliveryStatusLabels,
  type ReportPdfSnapshot,
} from '@nimzo/shared';
import { useCustomMutation, useInvalidate, useList } from '@refinedev/core';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { DetailItem } from '@/components/detail-item';
import { Postbox } from '@/components/postbox';

import { formatSentAt } from './format';

const chipColor: Record<ReportDeliveryStatus, 'success' | 'error' | 'info'> = {
  sent: 'success',
  failed: 'error',
  sending: 'info',
};

function contactEmail(snapshot: ReportPdfSnapshot) {
  return snapshot.branch?.contact_email?.trim() || snapshot.client?.contact_email?.trim() || null;
}

type EmailBoxProps = { reportId: string; folio: string; snapshot: ReportPdfSnapshot };

export function EmailBox({ reportId, folio, snapshot }: EmailBoxProps) {
  const { result, query } = useList<ReportDelivery>({
    resource: 'report_deliveries',
    filters: [{ field: 'report_id', operator: 'eq', value: reportId }],
    pagination: { pageSize: 1 },
  });
  const delivery = result.data[0];
  const { mutateAsync, mutation } = useCustomMutation<{ status: string }>();
  const invalidate = useInvalidate();
  const [confirming, setConfirming] = useState(false);
  const contact = contactEmail(snapshot);
  const resend = delivery?.status === 'sent';

  async function send() {
    setConfirming(false);
    try {
      await mutateAsync({
        url: 'functions/send-report-email',
        method: 'post',
        values: { report_id: reportId, resend },
        successNotification: {
          type: 'success',
          message: resend ? 'Correo reenviado' : 'Correo enviado',
          description: `El reporte ${folio} salió por correo.`,
        },
        errorNotification: (error) => ({
          type: 'error',
          message: 'No se pudo enviar el correo',
          description: error?.message,
        }),
      });
    } catch {
      return;
    } finally {
      await invalidate({ resource: 'report_deliveries', invalidates: ['list'] });
    }
  }

  const sending = mutation.isPending || delivery?.status === 'sending';

  return (
    <Postbox title="Correo">
      {query.isLoading ? (
        <Skeleton variant="rectangular" height={96} />
      ) : (
        <>
          <DetailItem label="Estado">
            {delivery ? (
              <Chip
                size="small"
                color={chipColor[delivery.status]}
                label={reportDeliveryStatusLabels[delivery.status]}
              />
            ) : (
              <Chip size="small" variant="outlined" label="Sin enviar" />
            )}
          </DetailItem>
          {delivery && delivery.recipients.length > 0 ? (
            <DetailItem label="Para">{delivery.recipients.join(', ')}</DetailItem>
          ) : (
            <DetailItem label="Contacto">
              {contact ?? (
                <Typography variant="body2" color="text.secondary">
                  Sin correo de contacto. Solo llega la copia a Nimzo.
                </Typography>
              )}
            </DetailItem>
          )}
          {delivery && delivery.copies.length > 0 && (
            <DetailItem label="Copia">{delivery.copies.join(', ')}</DetailItem>
          )}
          {delivery?.sent_at && (
            <DetailItem label="Enviado">{formatSentAt(delivery.sent_at)}</DetailItem>
          )}
          {delivery && (
            <DetailItem label="Intentos">
              {delivery.attempts}
              <Typography variant="body2" color="text.secondary">
                Último: {formatSentAt(delivery.last_attempt_at)}
              </Typography>
            </DetailItem>
          )}
          {delivery?.status === 'failed' && delivery.last_error && (
            <DetailItem label="Error">
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                {delivery.last_error}
              </Typography>
            </DetailItem>
          )}
          <Button
            variant="outlined"
            fullWidth
            startIcon={<SendOutlined />}
            onClick={() => (resend ? setConfirming(true) : send())}
            loading={sending}
            sx={{ mt: 1.5 }}
          >
            {resend ? 'Reenviar correo' : 'Enviar correo'}
          </Button>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        title="¿Reenviar el correo?"
        confirmLabel="Reenviar"
        onConfirm={send}
        onClose={() => setConfirming(false)}
      >
        El reporte {folio} se enviará otra vez
        {delivery?.recipients.length ? ` a ${delivery.recipients.join(', ')}` : ''}
        {delivery?.copies.length ? `, con copia a ${delivery.copies.join(', ')}` : ''}.
      </ConfirmDialog>
    </Postbox>
  );
}
