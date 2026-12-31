import Add from '@mui/icons-material/Add';
import Close from '@mui/icons-material/Close';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid2';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { coveredYear, mexicoToday, type Company, type Profile } from '@nimzo/shared';
import { useList, useNotification } from '@refinedev/core';
import { useId, useState, type FormEvent } from 'react';

import { RecordAutocomplete } from '@/components/record-autocomplete';
import { StatusChip } from '@/components/status-chip';
import { formatDay, useBillingSettings } from '@/lib/billing';

import {
  useCompanySubscription,
  useSubscriptionActions,
  type EmailOutcome,
  type NewCompany,
  type NewTechnician,
  type RegisterPaymentResult,
} from './use-subscriptions';

export type PaymentCompany = { id: string; name: string };

type RegisterPaymentDialogProps = {
  open: boolean;
  company?: PaymentCompany;
  reactivateEmail?: string;
  startWithTechnician?: boolean;
  intro?: string;
  onClose: () => void;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emptyTechnician: NewTechnician = { email: '', full_name: '', phone: '' };
const emptyCompany: NewCompany = { name: '', contact_email: '', contact_phone: '' };

const emailMessages: Record<EmailOutcome, string> = {
  sent: 'Les enviamos el correo de confirmación.',
  failed: 'Algún correo no se pudo enviar. Reenvíalo desde la caja Suscripción de cada técnico.',
  not_sent: 'No se envió correo.',
};

function digits(text: string) {
  return text.replace(/[\s-]/g, '');
}

function summary(result: RegisterPaymentResult) {
  const until = `Vigente hasta el ${formatDay(result.covers_until)}.`;
  if (result.duplicate) {
    return result.created > 0 ? `${until} Se dieron de alta los técnicos que faltaban.` : until;
  }
  return [
    result.company_created ? 'Se creó la empresa.' : '',
    result.created === 1 ? 'Se creó 1 cuenta.' : '',
    result.created > 1 ? `Se crearon ${result.created} cuentas.` : '',
    result.reactivated === 1 ? 'Se reactivó 1 cuenta.' : '',
    result.reactivated > 1 ? `Se reactivaron ${result.reactivated} cuentas.` : '',
    until,
    emailMessages[result.email],
  ]
    .filter(Boolean)
    .join(' ');
}

export function RegisterPaymentDialog({
  open,
  company,
  reactivateEmail,
  startWithTechnician,
  intro,
  onClose,
}: RegisterPaymentDialogProps) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      maxWidth="md"
      fullWidth
    >
      {open ? (
        <PaymentForm
          titleId={titleId}
          company={company}
          reactivateEmail={reactivateEmail}
          startWithTechnician={startWithTechnician}
          intro={intro}
          onBusy={setBusy}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function CurrentTechnicians({
  companyId,
  deactivatedByJob,
  reactivate,
  onToggle,
}: {
  companyId: string;
  deactivatedByJob: string[];
  reactivate: Set<string>;
  onToggle: (email: string, checked: boolean) => void;
}) {
  const { result, query } = useList<Profile>({
    resource: 'profiles',
    filters: [{ field: 'company_id', operator: 'eq', value: companyId }],
    sorters: [{ field: 'full_name', order: 'asc' }],
    pagination: { mode: 'off' },
  });

  if (query.isLoading) return <Skeleton height={48} />;
  if (query.isError) {
    return <Alert severity="error">No se pudieron cargar los técnicos de la empresa.</Alert>;
  }
  if (result.data.length === 0) {
    return <Typography color="text.secondary">Esta empresa aún no tiene técnicos.</Typography>;
  }

  return (
    <Stack spacing={1}>
      {result.data.map((technician) => (
        <Box
          key={technician.id}
          sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}
        >
          <Box sx={{ flex: 1, minWidth: 200 }}>
            <Typography sx={{ fontWeight: 600 }}>
              {technician.full_name || technician.email}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {technician.email}
            </Typography>
          </Box>
          {technician.is_active ? (
            <StatusChip active />
          ) : deactivatedByJob.includes(technician.id) || !technician.email ? (
            <Typography variant="body2" color="text.secondary">
              Se reactivará con este pago
            </Typography>
          ) : (
            <FormControlLabel
              control={
                <Checkbox
                  checked={reactivate.has(technician.email)}
                  onChange={(_, checked) => onToggle(technician.email ?? '', checked)}
                />
              }
              label="Reactivar"
            />
          )}
        </Box>
      ))}
    </Stack>
  );
}

type Problems = {
  companyName?: string;
  contactEmail?: string;
  contactPhone?: string;
  company?: string;
  technicians: { email?: string; full_name?: string; phone?: string }[];
  noTechnicians?: string;
  amount?: string;
  paidOn?: string;
};

function hasProblems(problems: Problems) {
  const { technicians, ...rest } = problems;
  return (
    Object.values(rest).some(Boolean) ||
    technicians.some((row) => Boolean(row.email || row.full_name || row.phone))
  );
}

function PaymentForm({
  titleId,
  company,
  reactivateEmail,
  startWithTechnician,
  intro,
  onBusy,
  onClose,
}: {
  titleId: string;
  company?: PaymentCompany;
  reactivateEmail?: string;
  startWithTechnician?: boolean;
  intro?: string;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const { open: notify } = useNotification();
  const billing = useBillingSettings();
  const { registerPayment, pending } = useSubscriptionActions();
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [companyId, setCompanyId] = useState<string | undefined>(company?.id);
  const [newCompany, setNewCompany] = useState<NewCompany>(emptyCompany);
  const [technicians, setTechnicians] = useState<NewTechnician[]>(
    startWithTechnician ? [emptyTechnician] : [],
  );
  const [reactivate, setReactivate] = useState<Set<string>>(
    () => new Set(reactivateEmail ? [reactivateEmail] : []),
  );
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [paidOn, setPaidOn] = useState(mexicoToday());
  const [trackingKey, setTrackingKey] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const isNew = mode === 'new';
  const subscription = useCompanySubscription(isNew ? undefined : companyId);
  const current = subscription.data;
  const suggested = current?.price?.price ?? billing.data?.price;
  const amount = typedAmount ?? (suggested !== undefined ? String(suggested) : '');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(paidOn);
  const ready = isNew || (Boolean(companyId) && subscription.isSuccess);
  const year =
    validDate && ready
      ? coveredYear({
          paidOn,
          currentPaidUntil: isNew ? null : (current?.subscription?.paid_until ?? null),
        })
      : null;

  function chooseMode(next: 'existing' | 'new') {
    setMode(next);
    setTypedAmount(null);
    if (next === 'new' && technicians.length === 0) setTechnicians([emptyTechnician]);
  }

  function updateTechnician(index: number, field: keyof NewTechnician, value: string) {
    setTechnicians((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  function findProblems(): Problems {
    const contactEmail = newCompany.contact_email.trim();
    const contactPhone = newCompany.contact_phone.trim();
    const filled = technicians.filter((row) => row.email.trim() || row.full_name.trim());
    const value = Number(amount);
    return {
      companyName:
        isNew && !newCompany.name.trim() ? 'Ingresa el nombre de la empresa.' : undefined,
      contactEmail:
        isNew && contactEmail && !emailPattern.test(contactEmail)
          ? 'Ingresa un correo válido.'
          : undefined,
      contactPhone:
        isNew && contactPhone && !/^\d{10}$/.test(digits(contactPhone))
          ? 'Debe tener 10 dígitos.'
          : undefined,
      company: !isNew && !companyId ? 'Elige la empresa que pagó.' : undefined,
      technicians: technicians.map((row) => {
        const empty = !row.email.trim() && !row.full_name.trim();
        if (empty) return {};
        return {
          email: emailPattern.test(row.email.trim()) ? undefined : 'Ingresa un correo válido.',
          full_name: row.full_name.trim() ? undefined : 'Ingresa su nombre completo.',
          phone:
            row.phone.trim() && !/^\d{10}$/.test(digits(row.phone))
              ? 'Debe tener 10 dígitos.'
              : undefined,
        };
      }),
      noTechnicians:
        isNew && filled.length === 0
          ? 'Agrega al menos un técnico: con su correo entra a la app.'
          : undefined,
      amount: !Number.isFinite(value) || value <= 0 ? 'Ingresa el monto pagado.' : undefined,
      paidOn: !validDate
        ? 'Ingresa la fecha del pago.'
        : paidOn > mexicoToday()
          ? 'No puede ser posterior a hoy.'
          : undefined,
    };
  }

  const problems = findProblems();
  const shown: Problems = submitted ? problems : { technicians: [] };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (hasProblems(problems)) return;

    const listed = technicians
      .filter((row) => row.email.trim())
      .map((row) => ({
        email: row.email.trim().toLowerCase(),
        full_name: row.full_name.trim(),
        phone: digits(row.phone),
      }));

    onBusy(true);
    try {
      const result = await registerPayment({
        ...(isNew
          ? {
              company: {
                name: newCompany.name.trim(),
                contact_email: newCompany.contact_email.trim().toLowerCase(),
                contact_phone: digits(newCompany.contact_phone),
              },
            }
          : { company_id: companyId }),
        technicians: [...listed, ...(isNew ? [] : [...reactivate].map((email) => ({ email })))],
        amount: Number(amount),
        paid_on: paidOn,
        tracking_key: trackingKey.trim(),
      });
      notify?.({
        type: result.email === 'failed' ? 'error' : 'success',
        message: result.duplicate ? 'Ese pago ya estaba registrado' : 'Pago registrado',
        description: summary(result),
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
      <DialogTitle id={titleId}>
        {company ? `Registrar pago de ${company.name}` : 'Registrar pago'}
      </DialogTitle>
      <DialogContent>
        {intro ? (
          <Alert severity="info" sx={{ mb: 2 }}>
            {intro}
          </Alert>
        ) : null}
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Registra una transferencia que ya viste en la cuenta bancaria. Un pago cubre a todos los
          técnicos de la empresa hasta la misma fecha y a cada uno le llega un correo.
        </Typography>

        <Stack spacing={3.5} divider={<Divider flexItem />}>
          {company ? null : (
            <Box component="section" aria-labelledby={`${titleId}-company`}>
              <SectionTitle id={`${titleId}-company`}>Empresa</SectionTitle>
              <RadioGroup
                row
                aria-label="¿La empresa ya está registrada?"
                value={mode}
                onChange={(event) => chooseMode(event.target.value as 'existing' | 'new')}
                sx={{ mb: 1.5 }}
              >
                <FormControlLabel value="existing" control={<Radio />} label="Ya registrada" />
                <FormControlLabel value="new" control={<Radio />} label="Empresa nueva" />
              </RadioGroup>
              {isNew ? (
                <Grid container spacing={2}>
                  <Grid size={12}>
                    <TextField
                      label="Nombre de la empresa"
                      required
                      autoFocus
                      value={newCompany.name}
                      onChange={(event) =>
                        setNewCompany((value) => ({ ...value, name: event.target.value }))
                      }
                      error={Boolean(shown.companyName)}
                      helperText={
                        shown.companyName ?? 'Si es un técnico independiente, puede ser su nombre.'
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 7 }}>
                    <TextField
                      label="Correo de contacto (opcional)"
                      type="email"
                      autoComplete="off"
                      value={newCompany.contact_email}
                      onChange={(event) =>
                        setNewCompany((value) => ({ ...value, contact_email: event.target.value }))
                      }
                      error={Boolean(shown.contactEmail)}
                      helperText={
                        shown.contactEmail ??
                        'Recibe los avisos de renovación, además de los técnicos.'
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      label="Teléfono (opcional)"
                      type="tel"
                      value={newCompany.contact_phone}
                      onChange={(event) =>
                        setNewCompany((value) => ({ ...value, contact_phone: event.target.value }))
                      }
                      error={Boolean(shown.contactPhone)}
                      helperText={shown.contactPhone ?? '10 dígitos'}
                    />
                  </Grid>
                </Grid>
              ) : (
                <RecordAutocomplete<Company>
                  resource="companies"
                  label="Empresa"
                  value={companyId}
                  onChange={(id) => {
                    setCompanyId(id);
                    setTypedAmount(null);
                    setReactivate(new Set());
                  }}
                  getOptionLabel={(option) => option.name}
                  noOptionsText="No hay empresas activas con ese nombre"
                  error={shown.company}
                  autoFocus
                />
              )}
            </Box>
          )}

          <Box component="section" aria-labelledby={`${titleId}-technicians`}>
            <SectionTitle id={`${titleId}-technicians`}>Técnicos</SectionTitle>
            {!isNew && companyId ? (
              <Box sx={{ mb: technicians.length > 0 ? 2.5 : 1 }}>
                <CurrentTechnicians
                  companyId={companyId}
                  deactivatedByJob={current?.subscription?.deactivated_technicians ?? []}
                  reactivate={reactivate}
                  onToggle={(email, checked) =>
                    setReactivate((value) => {
                      const next = new Set(value);
                      if (checked) next.add(email);
                      else next.delete(email);
                      return next;
                    })
                  }
                />
              </Box>
            ) : null}
            <Stack spacing={2}>
              {technicians.map((row, index) => {
                const rowProblems = shown.technicians[index] ?? {};
                return (
                  <Grid container spacing={1.5} key={index} sx={{ alignItems: 'flex-start' }}>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <TextField
                        label="Correo del técnico nuevo"
                        type="email"
                        required
                        autoComplete="off"
                        autoFocus={Boolean(company) && index === 0}
                        value={row.email}
                        onChange={(event) => updateTechnician(index, 'email', event.target.value)}
                        error={Boolean(rowProblems.email)}
                        helperText={rowProblems.email ?? 'Con este correo entra a la app.'}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 4 }}>
                      <TextField
                        label="Nombre completo"
                        required
                        value={row.full_name}
                        onChange={(event) =>
                          updateTechnician(index, 'full_name', event.target.value)
                        }
                        error={Boolean(rowProblems.full_name)}
                        helperText={rowProblems.full_name ?? ' '}
                      />
                    </Grid>
                    <Grid size={{ xs: 10, sm: 3 }}>
                      <TextField
                        label="Teléfono (opcional)"
                        type="tel"
                        value={row.phone}
                        onChange={(event) => updateTechnician(index, 'phone', event.target.value)}
                        error={Boolean(rowProblems.phone)}
                        helperText={rowProblems.phone ?? ' '}
                      />
                    </Grid>
                    <Grid
                      size={{ xs: 2, sm: 1 }}
                      sx={{ display: 'flex', justifyContent: 'center' }}
                    >
                      <IconButton
                        aria-label={`Quitar al técnico nuevo ${index + 1}`}
                        onClick={() => setTechnicians((rows) => rows.filter((_, i) => i !== index))}
                        sx={{ mt: 0.5 }}
                      >
                        <Close />
                      </IconButton>
                    </Grid>
                  </Grid>
                );
              })}
            </Stack>
            <Button
              startIcon={<Add />}
              onClick={() => setTechnicians((rows) => [...rows, emptyTechnician])}
              sx={{ mt: technicians.length > 0 ? 1 : 0 }}
            >
              {technicians.length > 0 ? 'Agregar otro técnico' : 'Agregar técnico nuevo'}
            </Button>
            {shown.noTechnicians ? (
              <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>
                {shown.noTechnicians}
              </Typography>
            ) : null}
          </Box>

          <Box component="section" aria-labelledby={`${titleId}-payment`}>
            <SectionTitle id={`${titleId}-payment`}>Pago</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Monto"
                  required
                  type="number"
                  value={amount}
                  onChange={(event) => setTypedAmount(event.target.value)}
                  error={Boolean(shown.amount)}
                  helperText={
                    shown.amount ?? (current?.price ? 'Precio de esta empresa.' : 'Precio base.')
                  }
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
                  error={Boolean(shown.paidOn)}
                  helperText={shown.paidOn ?? ' '}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: mexicoToday() } }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  label="Clave de rastreo (opcional)"
                  value={trackingKey}
                  onChange={(event) => setTrackingKey(event.target.value)}
                  helperText="Evita registrar el mismo pago dos veces."
                />
              </Grid>
            </Grid>
          </Box>
        </Stack>

        {year ? (
          <Alert severity="success" icon={false} sx={{ mt: 3 }}>
            {isNew ? 'Se creará la empresa con sus técnicos. ' : ''}
            Quedará vigente del {formatDay(year.from)} al <strong>{formatDay(year.until)}</strong>.
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" variant="contained" loading={pending}>
          Registrar pago
        </Button>
      </DialogActions>
    </Box>
  );
}

function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <Typography id={id} component="h3" variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
      {children}
    </Typography>
  );
}
