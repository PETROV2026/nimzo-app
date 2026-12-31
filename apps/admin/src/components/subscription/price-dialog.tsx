import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useNotification } from '@refinedev/core';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';

import { formatMoney } from '@/lib/billing';

import { saveCompanyPrice, subscriptionQueryKey } from './use-subscriptions';

type PriceDialogProps = {
  open: boolean;
  companyId: string;
  companyName: string;
  price: number | null;
  basePrice: number | undefined;
  onClose: () => void;
};

export function PriceDialog({
  open,
  companyId,
  companyName,
  price,
  basePrice,
  onClose,
}: PriceDialogProps) {
  const titleId = useId();
  const { open: notify } = useNotification();
  const queryClient = useQueryClient();
  const [value, setValue] = useState(price === null ? '' : String(price));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    const amount = Number(trimmed);
    if (trimmed && (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000)) {
      return setError('Ingresa un precio mayor a cero, o déjalo vacío para usar el precio base.');
    }
    setError(null);
    setSaving(true);
    try {
      await saveCompanyPrice(companyId, trimmed ? Math.round(amount * 100) / 100 : null);
      await queryClient.invalidateQueries({ queryKey: subscriptionQueryKey(companyId) });
      notify?.({
        type: 'success',
        message: trimmed ? 'Precio de la empresa guardado' : 'La empresa usará el precio base',
        description: companyName,
      });
      onClose();
    } catch {
      setError('No fue posible guardar el precio. Verifica tu conexión e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      aria-labelledby={titleId}
      maxWidth="xs"
      fullWidth
    >
      <Box component="form" noValidate onSubmit={save}>
        <DialogTitle id={titleId}>Precio de {companyName}</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2.5 }}>
            Es el monto sugerido al registrar su pago y el que ven sus avisos de renovación. No
            cambia los pagos ya registrados.
          </Typography>
          <TextField
            label="Precio anual de la empresa"
            type="number"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoFocus
            helperText={
              basePrice === undefined
                ? 'Déjalo vacío para usar el precio base.'
                : `Déjalo vacío para usar el precio base (${formatMoney(basePrice)}).`
            }
            slotProps={{
              input: {
                startAdornment: <InputAdornment position="start">$</InputAdornment>,
                endAdornment: <InputAdornment position="end">MXN</InputAdornment>,
              },
            }}
          />
          {error ? (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={saving}>
            Guardar precio
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
