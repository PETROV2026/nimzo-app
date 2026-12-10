import type { CrudFilter } from '@refinedev/core';

export const FOLIO_MAX_DIGITS = 9;
export const MIN_DATE = '2020-01-01';

type ReportFilters = {
  folio: string;
  clientId: string | undefined;
  packageId: string | undefined;
  formId: string;
  from: string;
  to: string;
};

const folioPattern = new RegExp(`^\\d{1,${FOLIO_MAX_DIGITS}}$`);
const noMatch: CrudFilter = { field: 'id', operator: 'null', value: true };

function startOfDay(date: string, addDays = 0) {
  const day = new Date(`${date}T00:00:00`);
  day.setDate(day.getDate() + addDays);
  return day.toISOString();
}

function folioFilter(folio: string): CrudFilter {
  const digits = folio.replace(/^0+(?=\d)/, '');
  return folioPattern.test(digits)
    ? { field: 'folio', operator: 'eq', value: Number(digits) }
    : noMatch;
}

export function reportCrudFilters({
  folio,
  clientId,
  packageId,
  formId,
  from,
  to,
}: ReportFilters): CrudFilter[] {
  const filters: CrudFilter[] = [];
  const term = folio.trim();
  if (term) filters.push(folioFilter(term));
  if (clientId) filters.push({ field: 'client_id', operator: 'eq', value: clientId });
  if (packageId) filters.push({ field: 'service_package_id', operator: 'eq', value: packageId });
  if (/^\d+$/.test(formId))
    filters.push({ field: 'service_form_id', operator: 'eq', value: Number(formId) });
  if (from >= MIN_DATE)
    filters.push({ field: 'sent_at', operator: 'gte', value: startOfDay(from) });
  if (to >= MIN_DATE) filters.push({ field: 'sent_at', operator: 'lt', value: startOfDay(to, 1) });
  return filters;
}
