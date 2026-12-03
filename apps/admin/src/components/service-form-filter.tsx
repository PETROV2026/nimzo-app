import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { formTitle, type ServiceForm } from '@nimzo/shared';
import { useList } from '@refinedev/core';

type FormOption = Pick<ServiceForm, 'id' | 'name' | 'subtitle'>;

type ServiceFormFilterProps = {
  value: string;
  onChange: (id: string) => void;
};

export function ServiceFormFilter({ value, onChange }: ServiceFormFilterProps) {
  const { result } = useList<FormOption>({
    resource: 'service_forms',
    pagination: { mode: 'off' },
    sorters: [{ field: 'name', order: 'asc' }],
    meta: { select: 'id, name, subtitle' },
  });
  const forms = result.data;
  const current = forms.some((form) => String(form.id) === value) ? value : '';

  return (
    <TextField
      select
      label="Formato"
      value={current}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
      sx={{ width: { xs: '100%', sm: 240 } }}
    >
      <MenuItem value="">Todos los formatos</MenuItem>
      {forms.map((form) => (
        <MenuItem key={form.id} value={String(form.id)}>
          {formTitle(form)}
        </MenuItem>
      ))}
    </TextField>
  );
}
