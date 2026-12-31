import type { Company } from '@nimzo/shared';
import type { Ref } from 'react';

import { RecordAutocomplete } from '@/components/record-autocomplete';

type CompanyFieldProps = {
  value: string | undefined;
  onChange: (id: string | undefined) => void;
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  error?: string;
  helperText?: string;
  required?: boolean;
};

export function CompanyField(props: CompanyFieldProps) {
  return (
    <RecordAutocomplete<Company>
      {...props}
      resource="companies"
      label="Empresa"
      getOptionLabel={(company) => company.name}
      noOptionsText="No hay empresas activas con ese nombre"
    />
  );
}
