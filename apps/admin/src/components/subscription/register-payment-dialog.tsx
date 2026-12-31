import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid2';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { coveredYear, mexicoToday } from '@nimzo/shared';
import { useNotification } from '@refinedev/core';
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';

import { formatDay, useBillingSettings } from '@/lib/billing';
import { supabase } from '@/lib/supabase';

import { useSubscriptionActions, type EmailOutcome } from './use-subscriptions';

export type PaymentTarget = { email: string; fullName: string; phone: string };

type RegisterPaymentDialogProps = {
  open: boolean;
  target?: PaymentTarget;
  onClose: () => void;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AccountLookup = {
  id: string;
  role: string;
  is_active: boolean;
  full_name: string;
  phone: string | null;
  paid_until: string | null;
} | null;

async function lookupAccount(email: string): Promise<AccountLookup> {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, role, is_active, full_name, phone')
    .eq('email', email)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('paid_until')
    .eq('technician_id', profile.id)
    .maybeSingle();
  return { ...profile, paid_until: subscription?.paid_until ?? null };
}

const emailMessages: Record<EmailOutcome, string> = {
  sent: 'Le enviamos el correo de confirmación.',
  failed: 'No se pudo enviar el correo. Reenvíalo desde la caja Suscripción del técnico.',
  not_sent: 'No se envió correo.',
};

export function RegisterPaymentDialog({ open, target, onClose }: RegisterPaymentDialogProps) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      maxWidth="sm"
      fullWidth
    >
      {open ? (
        <PaymentForm titleId={titleId} target={target} onBusy={setBusy} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function PaymentForm({
  titleId,
  target,
  onBusy,
  onClose,
}: {
  titleId: string;
  target?: PaymentTarget;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const { open: notify } = useNotification();
  const billing = useBillingSettings();
  const { registerPayment, pending } = useSubscriptionActions();
  const [email, setEmail] = useState(target?.email ?? '');
  const [typedName, setTypedName] = useState<string | null>(target?.fullName ?? null);
  const [typedPhone, setTypedPhone] = useState<string | null>(target?.phone ?? null);
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [paidOn, setPaidOn] = useState(mexicoToday());
  const [trackingKey, setTrackingKey] = useState('');
  const [error, setError] = useState<string | null>(null);

  const normalizedEmail = email.trim().toLowerCase();
  const lookup = useQuery({
    queryKey: ['payment-account', normalizedEmail],
    queryFn: () => lookupAccount(normalizedEmail),
    enabled: emailPattern.test(normalizedEmail),
    staleTime: 30_000,
  });
  const account = lookup.data;
  const fullName = typedName ?? account?.full_name ?? '';
  const phone = typedPhone ?? account?.phone ?? '';
  const amount = typedAmount ?? (billing.data ? String(billing.data.price) : '');

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(paidOn);
  const year =
    validDate && lookup.isSuccess
      ? coveredYear({ paidOn, currentPaidUntil: account?.paid_until ?? null })
      : null;
  const isAdmin = account?.role === 'admin';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(amount);
    if (!emailPattern.test(normalizedEmail)) return setError('Ingresa un correo válido.');
    if (!fullName.trim()) return setError('Ingresa el nombre completo.');
    if (phone.trim() && !/^\d{10}$/.test(phone.replace(/[\s-]/g, ''))) {
      return setError('El teléfono debe tener 10 dígitos.');
    }
    if (!Number.isFinite(value) || value <= 0) return setError('Ingresa el monto pagado.');
    if (!validDate) return setError('Ingresa la fecha del pago.');
    if (paidOn > mexicoToday()) return setError('La fecha del pago no puede ser posterior a hoy.');
    if (isAdmin)
      return setError(
        'Ese correo es de un administrador. Usa otro correo para la cuenta del técnico.',
      );
    setError(null);

    onBusy(true);
    try {
      const result = await registerPayment({
        email: normalizedEmail,
        full_name: fullName.trim(),
        phone: phone.replace(/[\s-]/g, ''),
        amount: value,
        paid_on: paidOn,
        tracking_key: trackingKey.trim(),
      });
      notify?.({
        type: result.email === 'failed' ? 'error' : 'success',
        message: result.duplicate ? 'Ese pago ya estaba registrado' : 'Pago registrado',
        description: result.duplicate
          ? `Vigente hasta el ${formatDay(result.covers_until)}.`
          : `${result.created ? 'Se creó la cuenta. ' : ''}Vigente hasta el ${formatDay(result.covers_until)}. ${emailMessages[result.email]}`,
      });
      onClose();
    } catch {
      return;
    } finally {
      onBusy(false);
    }
  }

  return (
    <Box component="form" noValidate onSubmit={submit}>
      <DialogTitle id={titleId}>Registrar pago</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 2.5 }}>
          Registra una transferencia que ya viste en la cuenta bancaria. Se crea o se extiende la
          cuenta del técnico y le llega un correo.
        </Typography>
        <Grid container spacing={2}>
          <Grid size={12}>
            <TextField
              label="Correo del técnico"
              type="email"
              required
              autoFocus={!target}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={Boolean(target)}
              helperText="Con este correo inicia sesión en la app."
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 7 }}>
            <TextField
              label="Nombre completo"
              required
              value={fullName}
              onChange={(event) => setTypedName(event.target.value)}
              disabled={Boolean(target) || Boolean(account)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 5 }}>
            <TextField
              label="Teléfono"
              value={phone}
              onChange={(event) => setTypedPhone(event.target.value)}
              disabled={Boolean(target) || Boolean(account)}
              helperText="10 dígitos (opcional)"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Monto"
              required
              type="number"
              value={amount}
              onChange={(event) => setTypedAmount(event.target.value)}
              slotProps={{
                input: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
              }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Fecha del pago"
              required
              type="date"
              value={paidOn}
              onChange={(event) => setPaidOn(event.target.value)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: mexicoToday() } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Clave de rastreo"
              value={trackingKey}
              onChange={(event) => setTrackingKey(event.target.value)}
              helperText="Evita registrar el mismo pago dos veces."
            />
          </Grid>
        </Grid>

        {isAdmin ? (
          <Alert severity="error" sx={{ mt: 2.5 }}>
            Ese correo es de un administrador. Usa otro correo para la cuenta del técnico.
          </Alert>
        ) : year ? (
          <Alert severity="info" sx={{ mt: 2.5 }}>
            {account ? '' : 'Se creará una cuenta nueva. '}
            {account && !account.is_active ? 'La cuenta está desactivada y se reactivará. ' : ''}
            Quedará vigente del {formatDay(year.from)} al <strong>{formatDay(year.until)}</strong>.
          </Alert>
        ) : null}
        {error ? (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" variant="contained" disabled={pending || isAdmin}>
          {pending ? 'Registrando…' : 'Registrar pago'}
        </Button>
      </DialogActions>
    </Box>
  );
}
