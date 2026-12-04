import { type CheckStatus, checkValueSchema } from './field-values.ts';
import type { FormField } from './form-definition.ts';
import { calcValue, type FormValues, isEmptyValue, numericValue } from './form-values.ts';

const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });

export const checkStatusLabels: Record<CheckStatus, string> = { ok: 'OK', na: 'N/A', x: 'X' };

export type AnswerDisplay =
  | { kind: 'empty' }
  | { kind: 'text'; text: string }
  | { kind: 'yes_no'; text: 'SÍ' | 'NO' }
  | { kind: 'status'; status: CheckStatus; measured?: string };

const asText = (text: string): AnswerDisplay => ({ kind: 'text', text });

function withUnit(text: string, unit: string | undefined) {
  return unit ? `${text} ${unit}` : text;
}

export function formatAnswerNumber(value: unknown) {
  const number = numericValue(value);
  return number === undefined ? String(value) : numberFormat.format(number);
}

export function formatAnswerDate(value: unknown) {
  const date = new Date(`${String(value)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
}

export function describeAnswer(field: FormField, value: unknown, showUnit = true): AnswerDisplay {
  if (field.type === 'checkbox') return asText(value === true ? 'Sí' : 'No');
  if (isEmptyValue(value)) return { kind: 'empty' };
  const unitOf = (unit: string | undefined) => (showUnit ? unit : undefined);

  switch (field.type) {
    case 'text':
      return asText(withUnit(String(value), unitOf(field.unit)));
    case 'calc':
      return asText(withUnit(formatAnswerNumber(value), unitOf(field.unit)));
    case 'date':
      return asText(formatAnswerDate(value));
    case 'time':
      return asText(String(value));
    case 'select':
    case 'choice':
      return asText(field.options.find((option) => option.value === value)?.label ?? String(value));
    case 'yes_no':
      return { kind: 'yes_no', text: value === 'yes' ? 'SÍ' : 'NO' };
    case 'check': {
      const check = checkValueSchema.safeParse(value);
      if (!check.success) return asText(String(value));
      const { status, value: measured } = check.data;
      return {
        kind: 'status',
        status,
        measured:
          measured === undefined
            ? undefined
            : withUnit(numberFormat.format(measured), unitOf(field.measurement?.unit)),
      };
    }
    case 'photos':
      return asText(Array.isArray(value) ? `${value.length} foto(s)` : String(value));
  }
}

export function fieldUnit(field: FormField) {
  if (field.type === 'text' || field.type === 'calc') return field.unit;
  return field.type === 'check' ? field.measurement?.unit : undefined;
}

export function cellValue(field: FormField, row: FormValues, root: FormValues) {
  return field.type === 'calc' ? calcValue(field.expression, row, root) : row[field.id];
}

export function columnTitle(label: string, unit?: string) {
  return unit ? `${label} (${unit})` : label;
}
