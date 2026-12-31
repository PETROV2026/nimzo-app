import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid2';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { useNotification } from '@refinedev/core';
import { useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';

import { Postbox } from '@/components/postbox';
import { formatDay, formatMoney, useBillingSettings } from '@/lib/billing';

import { PriceDialog } from './price-dialog';
import { RegisterPaymentDialog, type PaymentCompany } from './register-payment-dialog';
import { SubscriptionChip } from './subscription-chip';
import { useCompanySubscription, useSubscriptionActions } from './use-subscriptions';

type SubscriptionBoxProps = {
  company: PaymentCompany;
  technician?: { id: string; email: string; isActive: boolean };
  editablePrice?: boolean;
};

function Summary({
  label,
  children,
  note,
}: {
  label: string;
  children: ReactNode;
  note?: ReactNode;
}) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        {label}
      </Typography>
      <Box sx={{ fontWeight: 600 }}>{children}</Box>
      {note ? (
        <Typography component="div" variant="body2" color="text.secondary">
          {note}
        </Typography>
      ) : null}
    </Box>
  );
}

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
  const price = companyPrice ?? basePrice;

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

  const cell = technician ? { xs: 12, sm: 6, md: 3 } : { xs: 12, sm: 4 };

  return (
    <Postbox title="Suscripción de la empresa">
      {query.isLoading ? (
        <Skeleton height={96} />
      ) : query.isError ? (
        <Alert severity="error">No fue posible consultar la suscripción. Recarga la página.</Alert>
      ) : (
        <Stack spacing={2.5}>
          <Grid container spacing={2.5}>
            {technician ? (
              <Grid size={cell}>
                <Summary label="Empresa">
                  <Link component={RouterLink} to={`/companies/${company.id}/edit`}>
                    {company.name}
                  </Link>
                </Summary>
              </Grid>
            ) : null}
            <Grid size={cell}>
              <Summary label="Estado">
                <SubscriptionChip paidUntil={subscription?.paid_until} />
              </Summary>
            </Grid>
            <Grid size={cell}>
              <Summary label="Vigente hasta">
                {subscription ? formatDay(subscription.paid_until) : '—'}
              </Summary>
            </Grid>
            <Grid size={cell}>
              <Summary
                label="Precio anual"
                note={
                  <>
                    {companyPrice !== null ? 'Precio de la empresa' : 'Precio base'}
                    {editablePrice ? (
                      <>
                        {' · '}
                        <Link
                          component="button"
                          type="button"
                          variant="body2"
                          onClick={() => setEditingPrice(true)}
                          aria-label={`Cambiar el precio de ${company.name}`}
                        >
                          Cambiar
                        </Link>
                      </>
                    ) : null}
                  </>
                }
              >
                {price !== undefined ? formatMoney(price) : '—'}
              </Summary>
            </Grid>
          </Grid>

          {!subscription ? (
            <Typography color="text.secondary">
              Aún no hay pagos registrados. Sus técnicos se administran a mano hasta que registres
              el primer pago.
            </Typography>
          ) : null}

          {payments.length > 0 ? (
            <TableContainer>
              <Table size="small" aria-label="Pagos registrados">
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha del pago</TableCell>
                    <TableCell align="right">Monto</TableCell>
                    <TableCell>Periodo que cubre</TableCell>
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
            </TableContainer>
          ) : null}

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            <Button variant="outlined" onClick={() => setRegistering(true)}>
              Registrar pago
            </Button>
            {technician && subscription ? (
              <Button onClick={resend} loading={pending}>
                Reenviar correo al técnico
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
