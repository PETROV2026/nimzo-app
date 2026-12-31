import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import WhatsApp from '@mui/icons-material/WhatsApp';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { supportEmail, whatsappLink } from '@nimzo/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { Notice } from '@/components/notice';
import { billingConfigured, formatMoney } from '@/lib/billing';
import { tokens } from '@/theme';

import { createAccountClient } from './account-client';
import { AccountLayout } from './account-layout';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title} sx={{ display: 'flex', gap: 2 }}>
      <Box
        aria-hidden
        sx={{
          flexShrink: 0,
          width: 32,
          height: 32,
          borderRadius: '50%',
          bgcolor: tokens.tealStrong,
          color: tokens.white,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 700,
        }}
      >
        {number}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="h2" sx={{ fontSize: 18, fontWeight: 700, mb: 1 }}>
          {title}
        </Typography>
        {children}
      </Box>
    </Box>
  );
}

function Detail({ label, value, action }: { label: string; value: string; action?: ReactNode }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        py: 1,
        '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' },
      }}
    >
      <Typography sx={{ width: 112, flexShrink: 0, color: tokens.gray }}>{label}</Typography>
      <Typography sx={{ flex: 1, fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</Typography>
      {action}
    </Box>
  );
}

export function ContractPage() {
  const [client] = useState(createAccountClient);
  const [copied, setCopied] = useState(false);
  const [company, setCompany] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [technicians, setTechnicians] = useState('');
  const settings = useQuery({
    queryKey: ['public-billing-settings'],
    queryFn: async () => {
      const { data, error } = await client.from('billing_settings').select('*').maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const billing = settings.data;

  async function copyClabe() {
    if (!billing) return;
    await navigator.clipboard.writeText(billing.clabe);
    setCopied(true);
  }

  const ready = company.trim() !== '' && name.trim() !== '' && emailPattern.test(email.trim());
  const message = [
    'Hola, envío el comprobante de pago de la suscripción anual a Nimzo.',
    `Empresa: ${company.trim()}`,
    `Contacto: ${name.trim()}`,
    `Correo: ${email.trim().toLowerCase()}`,
    phone.trim() ? `Teléfono: ${phone.trim()}` : '',
    technicians.trim() ? `Técnicos:\n${technicians.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <AccountLayout
      title="Contrata Nimzo"
      description="La suscripción anual da acceso a la app a todos los técnicos de tu empresa, para hacer y enviar sus reportes de servicio durante un año."
    >
      {settings.isLoading ? (
        <Skeleton height={240} />
      ) : !billingConfigured(billing) || !billing ? (
        <Notice severity="warning" title="La información de pago todavía no está disponible">
          Escríbenos a {supportEmail} y te decimos cómo contratar.
        </Notice>
      ) : (
        <Stack spacing={3.5}>
          <Box>
            <Typography sx={{ fontSize: 32, fontWeight: 700, lineHeight: 1.2 }}>
              {formatMoney(Number(billing.price))}{' '}
              <Box component="span" sx={{ fontSize: 18, fontWeight: 500, color: tokens.gray }}>
                MXN al año por empresa
              </Box>
            </Typography>
            <Typography sx={{ color: tokens.gray, mt: 1 }}>
              Un solo pago cubre a todos los técnicos de tu empresa. Si trabajas por tu cuenta, tu
              empresa eres tú.
            </Typography>
          </Box>

          <Step number={1} title="Haz una transferencia SPEI">
            <Typography sx={{ color: tokens.gray, mb: 1 }}>
              Desde la app o el portal de tu banco, con estos datos:
            </Typography>
            <Box>
              <Detail label="Monto" value={formatMoney(Number(billing.price))} />
              <Detail label="Banco" value={billing.bank} />
              <Detail label="Beneficiario" value={billing.beneficiary} />
              <Detail
                label="CLABE"
                value={billing.clabe}
                action={
                  <Button
                    size="small"
                    startIcon={<ContentCopyOutlined />}
                    onClick={copyClabe}
                    aria-label="Copiar la CLABE"
                  >
                    {copied ? 'Copiada' : 'Copiar'}
                  </Button>
                }
              />
              <Detail label="Concepto" value="Nimzo [NOMBRE DE TU EMPRESA]" />
            </Box>
          </Step>

          <Step number={2} title="Manda tu comprobante por WhatsApp">
            <Typography sx={{ color: tokens.gray, mb: 2 }}>
              Escribe los datos de tu empresa: con ellos creamos las cuentas. Al tocar el botón se
              abre WhatsApp con el mensaje listo; adjunta la captura o el PDF de tu transferencia.
            </Typography>
            <Stack spacing={2}>
              <TextField
                label="Nombre de la empresa"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
                autoComplete="organization"
                helperText="Si trabajas por tu cuenta, escribe tu nombre."
                size="medium"
                fullWidth
              />
              <TextField
                label="Tu nombre completo"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                size="medium"
                fullWidth
              />
              <TextField
                label="Correo"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                helperText="Con este correo iniciarás sesión en la app y recibirás los avisos de renovación."
                size="medium"
                fullWidth
              />
              <TextField
                label="Teléfono (opcional)"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoComplete="tel"
                size="medium"
                fullWidth
              />
              <TextField
                label="Otros técnicos que usarán la app (opcional)"
                value={technicians}
                onChange={(event) => setTechnicians(event.target.value)}
                helperText="Nombre y correo de cada uno, uno por línea. También puedes agregarlos después."
                multiline
                minRows={3}
                size="medium"
                fullWidth
              />
              <Button
                component="a"
                href={ready ? whatsappLink(billing.whatsapp, message) : undefined}
                target="_blank"
                rel="noopener noreferrer"
                variant="contained"
                size="large"
                startIcon={<WhatsApp />}
                disabled={!ready}
                sx={{ minHeight: 56 }}
              >
                Enviar comprobante por WhatsApp
              </Button>
              {!ready ? (
                <Typography sx={{ fontSize: 14, color: tokens.muted }}>
                  Escribe el nombre de la empresa, tu nombre y un correo válido para continuar.
                </Typography>
              ) : null}
            </Stack>
          </Step>

          <Step number={3} title="Recibe tu acceso">
            <Typography sx={{ color: tokens.gray }}>
              Cuando registremos el pago, cada técnico recibirá un correo para crear su contraseña y
              descargar la app.
            </Typography>
          </Step>
        </Stack>
      )}
    </AccountLayout>
  );
}
