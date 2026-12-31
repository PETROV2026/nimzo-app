import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid2';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  clabeProblem,
  splitWhatsapp,
  whatsappCountries,
  whatsappNumber,
  whatsappProblem,
  type BillingSettings,
  type WhatsappCountryCode,
} from '@nimzo/shared';
import { useNotification } from '@refinedev/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { PageHeader } from '@/components/page-header';
import { Postbox } from '@/components/postbox';
import { billingConfigured, billingQueryKey, useBillingSettings } from '@/lib/billing';
import { supabase } from '@/lib/supabase';

type Values = {
  price: string;
  bank: string;
  beneficiary: string;
  clabe: string;
  whatsappCountry: WhatsappCountryCode;
  whatsapp: string;
};

function digits(text: string) {
  return text.replace(/[\s-]/g, '');
}

function valuesFrom(settings: BillingSettings): Values {
  return {
    price: String(settings.price),
    bank: settings.bank,
    beneficiary: settings.beneficiary,
    clabe: settings.clabe,
    whatsappCountry: splitWhatsapp(settings.whatsapp).countryCode,
    whatsapp: splitWhatsapp(settings.whatsapp).local,
  };
}

function problems(values: Values) {
  const price = Number(values.price);
  return {
    price: !Number.isFinite(price) || price <= 0 ? 'Ingresa el precio anual.' : null,
    bank: values.bank.trim() ? null : 'Ingresa el banco.',
    beneficiary: values.beneficiary.trim() ? null : 'Ingresa el beneficiario.',
    clabe: clabeProblem(values.clabe),
    whatsapp: whatsappProblem(values.whatsapp),
  };
}

function BillingForm({ settings }: { settings: BillingSettings }) {
  const { open: notify } = useNotification();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Values>(() => valuesFrom(settings));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = problems(values);
  const shown = submitted
    ? found
    : { price: null, bank: null, beneficiary: null, clabe: null, whatsapp: null };

  const field = (name: Exclude<keyof Values, 'whatsappCountry'>) => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
    error: Boolean(shown[name]),
  });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(found).some(Boolean)) return;
    setSaving(true);
    setError(null);
    const { error: saveError } = await supabase
      .from('billing_settings')
      .update({
        price: Number(values.price),
        bank: values.bank.trim(),
        beneficiary: values.beneficiary.trim(),
        clabe: digits(values.clabe),
        whatsapp: whatsappNumber(values.whatsappCountry, values.whatsapp),
      })
      .eq('id', true);
    setSaving(false);
    if (saveError) {
      setError(
        'No fue posible guardar los datos de cobro. Verifica tu conexión e inténtalo de nuevo.',
      );
      return;
    }
    await queryClient.invalidateQueries({ queryKey: billingQueryKey });
    notify?.({ type: 'success', message: 'Datos de cobro guardados' });
  }

  return (
    <Box component="form" noValidate onSubmit={save}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Precio base anual"
            required
            type="number"
            {...field('price')}
            helperText={shown.price ?? 'IVA incluido. Lo pagan las empresas sin precio propio.'}
            slotProps={{
              input: {
                startAdornment: <InputAdornment position="start">$</InputAdornment>,
                endAdornment: <InputAdornment position="end">MXN</InputAdornment>,
              },
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField label="Banco" required {...field('bank')} helperText={shown.bank ?? ' '} />
        </Grid>
        <Grid size={12}>
          <TextField
            label="Beneficiario"
            required
            {...field('beneficiary')}
            helperText={
              shown.beneficiary ?? 'Nombre o razón social que verá el técnico al transferir.'
            }
          />
        </Grid>
        <Grid size={12}>
          <TextField
            label="CLABE"
            required
            {...field('clabe')}
            helperText={shown.clabe ?? '18 dígitos. Se revisa el dígito verificador.'}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 5 }}>
          <TextField
            select
            label="País del WhatsApp"
            value={values.whatsappCountry}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                whatsappCountry: event.target.value as WhatsappCountryCode,
              }))
            }
            helperText=" "
          >
            {whatsappCountries.map((country) => (
              <MenuItem key={country.code} value={country.code}>
                {country.label}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 7 }}>
          <TextField
            label="WhatsApp para comprobantes"
            required
            {...field('whatsapp')}
            helperText={shown.whatsapp ?? '10 dígitos, sin la lada del país.'}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">+{values.whatsappCountry}</InputAdornment>
                ),
              },
              htmlInput: { inputMode: 'tel' },
            }}
          />
        </Grid>
      </Grid>
      {error ? (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      ) : null}
      <Button type="submit" variant="contained" disabled={saving} sx={{ mt: 2 }}>
        {saving ? 'Guardando…' : 'Guardar'}
      </Button>
    </Box>
  );
}

export function ToolsBilling() {
  const settings = useBillingSettings();

  return (
    <>
      <PageHeader
        title="Cobro"
        description="El precio y los datos bancarios que ven los técnicos en la página para contratar y en los recordatorios de renovación."
      />
      <Box sx={{ maxWidth: 720 }}>
        <Postbox title="Datos de cobro">
          {settings.isLoading ? (
            <Skeleton height={200} />
          ) : settings.isError || !settings.data ? (
            <Alert severity="error">
              No fue posible consultar los datos de cobro. Recarga la página.
            </Alert>
          ) : (
            <>
              {!billingConfigured(settings.data) ? (
                <Alert severity="warning" sx={{ mb: 2.5 }}>
                  Falta configurar los datos bancarios. Mientras tanto la página para contratar no
                  muestra cómo pagar y no se envían recordatorios.
                </Alert>
              ) : null}
              <BillingForm key={settings.data.updated_at} settings={settings.data} />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5 }}>
                Página pública para contratar:{' '}
                <Link href="/contratar" target="_blank" rel="noopener">
                  {window.location.origin}/contratar
                </Link>
              </Typography>
            </>
          )}
        </Postbox>
      </Box>
    </>
  );
}
