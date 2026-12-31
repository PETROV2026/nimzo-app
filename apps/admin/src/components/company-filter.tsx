import type { Company } from '@nimzo/shared';

import { RecordFilter } from '@/components/record-filter';

type CompanyFilterProps = {
  value: string | undefined;
  onChange: (id: string | undefined) => void;
};

export function CompanyFilter({ value, onChange }: CompanyFilterProps) {
  return (
    <RecordFilter<Company>
      resource="companies"
      label="Empresa"
      placeholder="Todas las empresas"
      noOptionsText="No hay empresas"
      value={value}
      onChange={onChange}
      getOptionLabel={(company) => company.name}
      sortField="name"
    />
  );
}
