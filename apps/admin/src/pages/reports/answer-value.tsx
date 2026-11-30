import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { checkValueSchema, type FormField, isEmptyValue, numericValue } from '@nimzo/shared';

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });

const checkLabels = { ok: 'OK', na: 'N/A', x: 'X' } as const;
const checkColors = { ok: 'success', na: 'default', x: 'error' } as const;

function withUnit(text: string, unit: string | undefined) {
  return unit ? `${text} ${unit}` : text;
}

function formatNumber(value: unknown) {
  const number = numericValue(value);
  return number === undefined ? String(value) : numberFormat.format(number);
}

function formatDate(value: unknown) {
  const date = new Date(`${String(value)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
}

function CheckAnswer({ value, unit }: { value: unknown; unit: string | undefined }) {
  const check = checkValueSchema.safeParse(value);
  if (!check.success) return String(value);
  const { status, value: measured } = check.data;
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
      {measured !== undefined && withUnit(numberFormat.format(measured), unit)}
      <Chip size="small" label={checkLabels[status]} color={checkColors[status]} />
    </Box>
  );
}

type AnswerValueProps = { field: FormField; value: unknown; showUnit?: boolean };

export function AnswerValue({ field, value, showUnit = true }: AnswerValueProps) {
  if (field.type === 'checkbox') return value === true ? 'Sí' : 'No';
  if (isEmptyValue(value)) return <Typography color="text.secondary">Sin respuesta</Typography>;
  const unitOf = (unit: string | undefined) => (showUnit ? unit : undefined);

  switch (field.type) {
    case 'text':
      return withUnit(String(value), unitOf(field.unit));
    case 'calc':
      return withUnit(formatNumber(value), unitOf(field.unit));
    case 'date':
      return formatDate(value);
    case 'time':
      return String(value);
    case 'select':
    case 'choice':
      return field.options.find((option) => option.value === value)?.label ?? String(value);
    case 'yes_no':
      return <Chip size="small" variant="outlined" label={value === 'yes' ? 'SÍ' : 'NO'} />;
    case 'check':
      return <CheckAnswer value={value} unit={unitOf(field.measurement?.unit)} />;
    case 'photos':
      return Array.isArray(value) ? `${value.length} foto(s)` : String(value);
  }
}