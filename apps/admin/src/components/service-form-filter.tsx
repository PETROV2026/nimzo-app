import { formTitle, type ServiceForm } from '@nimzo/shared';

import { RecordFilter } from '@/components/record-filter';

type FormOption = Pick<ServiceForm, 'id' | 'name' | 'subtitle'>;

type ServiceFormFilterProps = {
  value: string | undefined;
  onChange: (id: string | undefined) => void;
};

export function ServiceFormFilter({ value, onChange }: ServiceFormFilterProps) {
  return (
    <RecordFilter<FormOption>
      resource="service_forms"
      label="Formato"
      placeholder="Todos los formatos"
      noOptionsText="No hay formatos"
      value={value}
      onChange={onChange}
      getOptionLabel={formTitle}
      sortField="name"
      select="id, name, subtitle"
    />
  );
}
