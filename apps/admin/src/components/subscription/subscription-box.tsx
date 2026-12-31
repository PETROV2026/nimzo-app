import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { mexicoToday, subscriptionStage, subscriptionStageLabels } from '@nimzo/shared';
import { useNotification } from '@refinedev/core';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';

import { DetailItem } from '@/components/detail-item';
import { Postbox } from '@/components/postbox';
import { formatDay, formatMoney, useBillingSettings } from '@/lib/billing';

import { PriceDialog } from './price-dialog';
import { RegisterPaymentDialog, type PaymentCompany } from './register-payment-dialog';
import { useCompanySubscription, useSubscriptionActions } from './use-subscriptions';

const stageColor = {
  current: 'primary',
  due_30: 'warning',
  due_7: 'warning',
  expired: 'error',
  deactivated: 'default',
} as const;

type SubscriptionBoxProps = {
  company: PaymentCompany;
  technician?: { id: string; email: string; isActive: boolean };
  editablePrice?: boolean;
};

export function SubscriptionBox({
  company,
  technician,
  editablePrice = false,
}: SubscriptionBoxProps) {
  const { open: notify } = useNotification();
  const { resendEmail, pending } = useSubscriptionActions();
  const billing = useBillingSettings();
  const [registering, setRegistering] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const query = useCompanySubscription(company.id);
  const subscription = query.data?.subscription;
  const payments = query.data?.payments ?? [];
  const companyPrice = query.data?.price ? Number(query.data.price.price) : null;
  const basePrice = billing.data ? Number(billing.data.price) : undefined;
  const stage = subscription ? subscriptionStage(subscription.paid_until, mexicoToday()) : null;

  async function resend() {
    if (!technician) return;
    try {
      const result = await resendEmail(technician.id);
      notify?.({
        type: result.email === 'failed' ? 'error' : 'success',
        message: result.email === 'sent' ? 'Correo reenviado' : 'No se pudo enviar el correo',
      });
    } catch {
      return;
    }
  }

  return (
    <Postbox title="Suscripción de la empresa">
      {query.isLoading ? (
        <Skeleton height={96} />
      ) : query.isError ? (
        <Alert severity="error">No fue posible consultar la suscripción. Recarga la página.</Alert>
      ) : (
        <Stack spacing={2}>
          <Box>
            {technician ? (
              <DetailItem label="Empresa">
                <Link component={RouterLink} to={`/companies/${company.id}/edit`}>
                  {company.name}
                </Link>
              </DetailItem>
            ) : null}
            {subscription && stage ? (
              <>
                <DetailItem label="Estado">
                  <Chip
                    size="small"
                    label={subscriptionStageLabels[stage]}
                    color={stageColor[stage]}
                    variant={stage === 'deactivated' ? 'outlined' : 'filled'}
                  />
                </DetailItem>
                <DetailItem label="Vigente hasta">{formatDay(subscription.paid_until)}</DetailItem>
              </>
            ) : null}
            <DetailItem label="Precio anual">
              {companyPrice !== null
                ? `${formatMoney(companyPrice)} (precio de la empresa)`
                : basePrice !== undefined
                  ? `${formatMoney(basePrice)} (precio base)`
                  : 'Precio base'}
            </DetailItem>
          </Box>

          {!subscription ? (
            <Typography color="text.secondary">
              Esta empresa no tiene pagos registrados. Sus técnicos se administran a mano hasta que
              registres su primer pago.
            </Typography>
          ) : null}

          {payments.length > 0 ? (
            <Table size="small" aria-label="Pagos registrados">
              <TableHead>
                <TableRow>
                  <TableCell>Fecha del pago</TableCell>
                  <TableCell align="right">Monto</TableCell>
                  <TableCell>Cubre</TableCell>
                  <TableCell>Clave de rastreo</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell>{formatDay(payment.paid_on)}</TableCell>
                    <TableCell align="right">{formatMoney(Number(payment.amount))}</TableCell>
                    <TableCell>
                      {formatDay(payment.covers_from)} al {formatDay(payment.covers_until)}
                    </TableCell>
                    <TableCell>{payment.tracking_key ?? 'Sin clave'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            <Button variant="contained" onClick={() => setRegistering(true)}>
              Registrar pago
            </Button>
            {editablePrice ? (
              <Button variant="outlined" onClick={() => setEditingPrice(true)}>
                Cambiar precio
              </Button>
            ) : null}
            {technician && subscription ? (
              <Button variant="outlined" onClick={resend} disabled={pending}>
                {pending ? 'Enviando…' : 'Reenviar correo'}
              </Button>
            ) : null}
          </Box>
        </Stack>
      )}
      <RegisterPaymentDialog
        open={registering}
        company={company}
        reactivateEmail={technician && !technician.isActive ? technician.email : undefined}
        onClose={() => setRegistering(false)}
      />
      {editingPrice ? (
        <PriceDialog
          open
          companyId={company.id}
          companyName={company.name}
          price={companyPrice}
          basePrice={basePrice}
          onClose={() => setEditingPrice(false)}
        />
      ) : null}
    </Postbox>
  );
}
