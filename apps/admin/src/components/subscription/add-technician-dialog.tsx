import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid2';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useNotification } from '@refinedev/core';
import { useId, useState, type FormEvent } from 'react';

import { formatDay } from '@/lib/billing';

import { useSubscriptionActions, type EmailOutcome, type NewTechnician } from './use-subscriptions';

type AddTechnicianDialogProps = {
  open: boolean;
  companyId: string;
  companyName: string;
  paidUntil: string;
  onClose: () => void;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const emailMessages: Record<EmailOutcome, string> = {
  sent: 'Le enviamos el correo para crear su contraseña.',
  failed: 'No se pudo enviar el correo. Reenvíalo desde la caja Suscripción del técnico.',
  not_sent: 'No se envió correo.',
};

export function AddTechnicianDialog({
  open,
  companyId,
  companyName,
  paidUntil,
  onClose,
}: AddTechnicianDialogProps) {
  const titleId = useId();
  const { open: notify } = useNotification();
  const { addTechnician, pending } = useSubscriptionActions();
  const [values, setValues] = useState<NewTechnician>({ email: '', full_name: '', phone: '' });
  const [submitted, setSubmitted] = useState(false);

  const email = values.email.trim().toLowerCase();
  const phone = values.phone.replace(/[\s-]/g, '');
  const problems = {
    email: emailPattern.test(email) ? null : 'Ingresa un correo válido.',
    full_name: values.full_name.trim() ? null : 'Ingresa su nombre completo.',
    phone: phone && !/^\d{10}$/.test(phone) ? 'Debe tener 10 dígitos.' : null,
  };
  const shown = submitted ? problems : { email: null, full_name: null, phone: null };

  const field = (name: keyof NewTechnician) => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
    error: Boolean(shown[name]),
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(problems).some(Boolean)) return;
    try {
      const result = await addTechnician(companyId, {
        email,
        full_name: values.full_name.trim(),
        phone,
      });
      notify?.({
        type: result.email === 'failed' ? 'error' : 'success',
        message: 'Técnico agregado',
        description: `Vigente hasta el ${formatDay(result.covers_until)}, como su empresa. ${emailMessages[result.email]}`,
      });
      onClose();
    } catch {
      return;
    }
  }

  return (
    <Dialog
      open={open}
      onClose={pending ? undefined : onClose}
      aria-labelledby={titleId}
      maxWidth="sm"
      fullWidth
    >
      <Box component="form" noValidate onSubmit={submit}>
        <DialogTitle id={titleId}>Agregar técnico a {companyName}</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2.5 }}>
            No genera otro cobro: queda cubierto hasta el {formatDay(paidUntil)}, como el resto de
            la empresa. Le llega un correo para crear su contraseña.
          </Typography>
          <Grid container spacing={2}>
            <Grid size={12}>
              <TextField
                label="Correo del técnico"
                type="email"
                required
                autoFocus
                autoComplete="off"
                {...field('email')}
                helperText={shown.email ?? 'Con este correo entra a la app.'}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 7 }}>
              <TextField
                label="Nombre completo"
                required
                {...field('full_name')}
                helperText={shown.full_name ?? ' '}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 5 }}>
              <TextField
                label="Teléfono (opcional)"
                type="tel"
                {...field('phone')}
                helperText={shown.phone ?? '10 dígitos'}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={pending}>
            Agregar técnico
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
