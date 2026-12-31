import Alert from '@mui/material/Alert';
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
  const [error, setError] = useState<string | null>(null);

  const field = (name: keyof NewTechnician) => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = values.email.trim().toLowerCase();
    const phone = values.phone.replace(/[\s-]/g, '');
    if (!emailPattern.test(email)) return setError('Ingresa un correo válido.');
    if (!values.full_name.trim()) return setError('Ingresa el nombre completo.');
    if (phone && !/^\d{10}$/.test(phone)) return setError('El teléfono debe tener 10 dígitos.');
    setError(null);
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
                {...field('email')}
                helperText="Con este correo inicia sesión en la app."
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 7 }}>
              <TextField label="Nombre completo" required {...field('full_name')} />
            </Grid>
            <Grid size={{ xs: 12, sm: 5 }}>
              <TextField label="Teléfono" {...field('phone')} helperText="10 dígitos (opcional)" />
            </Grid>
          </Grid>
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
          <Button type="submit" variant="contained" loading={pending}>
            Agregar técnico
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
