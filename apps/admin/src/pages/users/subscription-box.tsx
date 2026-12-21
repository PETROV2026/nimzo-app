import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import {
  mexicoToday,
  subscriptionStage,
  subscriptionStageLabels,
  type Subscription,
  type SubscriptionPayment,
} from '@nimzo/shared';
import { useNotification } from '@refinedev/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { DetailItem } from '@/components/detail-item';
import { Postbox } from '@/components/postbox';
import { formatDay, formatMoney } from '@/lib/billing';
import { supabase } from '@/lib/supabase';

import { RegisterPaymentDialog, type PaymentTarget } from './register-payment-dialog';
import { subscriptionQueryKey, useSubscriptionActions } from './use-subscriptions';

type SubscriptionData = {
  subscription: Subscription | null;
  payments: SubscriptionPayment[];
};

async function loadSubscription(technicianId: string): Promise<SubscriptionData> {
  const [subscription, payments] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('technician_id', technicianId).maybeSingle(),
    supabase
      .from('subscription_payments')
      .select('*')
      .eq('technician_id', technicianId)
      .order('covers_from', { ascending: false }),
  ]);
  if (subscription.error) throw subscription.error;
  if (payments.error) throw payments.error;
  return { subscription: subscription.data, payments: payments.data };
}

const stageColor = {
  current: 'primary',
  due_30: 'warning',
  due_7: 'warning',
  expired: 'error',
  deactivated: 'default',
} as const;

export function SubscriptionBox({
  technicianId,
  target,
}: {
  technicianId: string;
  target: PaymentTarget;
}) {
  const { open: notify } = useNotification();
  const { resendEmail, pending } = useSubscriptionActions();
  const [registering, setRegistering] = useState(false);
  const query = useQuery({
    queryKey: subscriptionQueryKey(technicianId),
    queryFn: () => loadSubscription(technicianId),
  });
  const subscription = query.data?.subscription;
  const payments = query.data?.payments ?? [];
  const stage = subscription ? subscriptionStage(subscription.paid_until, mexicoToday()) : null;

  async function resend() {
    try {
      const result = await resendEmail(technicianId);
      notify?.({
        type: result.email === 'failed' ? 'error' : 'success',
        message: result.email === 'sent' ? 'Correo reenviado' : 'No se pudo enviar el correo',
      });
    } catch {
      return;
    }
  }

  return (
    <Postbox title="Suscripción">
      {query.isLoading ? (
        <Skeleton height={96} />
      ) : query.isError ? (
        <Alert severity="error">No fue posible consultar la suscripción. Recarga la página.</Alert>
      ) : (
        <Stack spacing={2}>
          {!subscription || !stage ? (
            <Typography color="text.secondary">
              Esta cuenta no tiene pagos registrados. Se administra a mano desde esta página hasta
              que registres su primer pago.
            </Typography>
          ) : (
            <Box>
              <DetailItem label="Estado">
                <Chip
                  size="small"
                  label={subscriptionStageLabels[stage]}
                  color={stageColor[stage]}
                  variant={stage === 'deactivated' ? 'outlined' : 'filled'}
                />
              </DetailItem>
              <DetailItem label="Vigente hasta">{formatDay(subscription.paid_until)}</DetailItem>
            </Box>
          )}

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
            {subscription ? (
              <Button variant="outlined" onClick={resend} disabled={pending}>
                {pending ? 'Enviando…' : 'Reenviar correo'}
              </Button>
            ) : null}
          </Box>
        </Stack>
      )}
      <RegisterPaymentDialog
        open={registering}
        target={target}
        onClose={() => setRegistering(false)}
      />
    </Postbox>
  );
}
