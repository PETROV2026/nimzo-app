import type { CrudFilter } from '@refinedev/core';

export function companyCrudFilter(companyId: string | undefined): CrudFilter[] {
  return companyId ? [{ field: 'company_id', operator: 'eq', value: companyId }] : [];
}
