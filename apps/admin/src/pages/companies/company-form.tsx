import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid2';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { companyFormSchema, type Company, type CompanyFormInput } from '@nimzo/shared';
import type { HttpError } from '@refinedev/core';
import { useForm } from '@refinedev/react-hook-form';
import type { ReactNode } from 'react';
import { Controller, type Resolver } from 'react-hook-form';
import { Link as RouterLink, useNavigate } from 'react-router';

import { FormTextField } from '@/components/form-text-field';
import { Postbox } from '@/components/postbox';
import { listPath } from '@/lib/list-path';
import { ADMIN_BAR_HEIGHT } from '@/theme';

const emptyCompany: CompanyFormInput = {
  name: '',
  contact_email: '',
  contact_phone: '',
  is_active: true,
};

// Only the form's columns: a new logo must not reload the form and discard unsaved changes.
const formColumns = 'id, name, contact_email, contact_phone, is_active';

type CompanyFormProps = { action: 'create' | 'edit'; id?: string; children?: ReactNode };

export function CompanyForm({ action, id, children }: CompanyFormProps) {
  const isEdit = action === 'edit';
  const navigate = useNavigate();
  const {
    control,
    handleSubmit,
    refineCore: { onFinish, formLoading, query },
  } = useForm<Company, HttpError, CompanyFormInput>({
    refineCoreProps: {
      resource: 'companies',
      action,
      id,
      redirect: isEdit ? false : 'edit',
      meta: { select: formColumns },
      successNotification: (response) => ({
        type: 'success',
        message: isEdit ? 'Empresa guardada' : 'Empresa agregada',
        description: response?.data.name,
      }),
      onMutationSuccess: () => {
        if (isEdit) navigate(listPath('/companies'));
      },
    },
    resolver: zodResolver(companyFormSchema) as Resolver<CompanyFormInput>,
    defaultValues: emptyCompany,
  });

  const loadingRecord = isEdit && query?.isLoading;

  if (query?.isError) {
    return (
      <Alert severity="error">
        No se pudo cargar la empresa. Recarga la página para intentar de nuevo.
      </Alert>
    );
  }

  return (
    <Box component="form" noValidate onSubmit={handleSubmit((values) => onFinish(values))}>
      <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
        <Grid size={{ xs: 12, lg: 8, xl: 9 }}>
          <Stack spacing={2.5}>
            <Postbox title="Datos de la empresa">
              {loadingRecord ? (
                <>
                  <Skeleton height={48} />
                  <Skeleton height={48} />
                </>
              ) : (
                <Grid container spacing={2}>
                  <Grid size={12}>
                    <FormTextField
                      control={control}
                      name="name"
                      label="Nombre de la empresa"
                      required
                      helperText="Si es un técnico independiente, puede ser su nombre."
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormTextField
                      control={control}
                      name="contact_email"
                      label="Correo de contacto (opcional)"
                      type="email"
                      autoComplete="off"
                      helperText="Recibe la confirmación de cada pago y los avisos de renovación."
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FormTextField
                      control={control}
                      name="contact_phone"
                      label="Teléfono de contacto (opcional)"
                      type="tel"
                    />
                  </Grid>
                </Grid>
              )}
            </Postbox>

            {children}
          </Stack>
        </Grid>

        <Grid
          size={{ xs: 12, lg: 4, xl: 3 }}
          sx={{ position: { lg: 'sticky' }, top: { lg: ADMIN_BAR_HEIGHT + 20 } }}
        >
          <Postbox title={isEdit ? 'Guardar' : 'Agregar'} flush>
            <Box sx={{ p: 2 }}>
              {isEdit ? (
                <Controller
                  control={control}
                  name="is_active"
                  render={({ field }) => (
                    <>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={field.value}
                            onChange={(_, checked) => field.onChange(checked)}
                            disabled={loadingRecord}
                          />
                        }
                        label={field.value ? 'Empresa activa' : 'Empresa inactiva'}
                      />
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        A una empresa inactiva no se le pueden agregar clientes. Sus técnicos
                        conservan su acceso; desactívalos en Usuarios.
                      </Typography>
                    </>
                  )}
                />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  La empresa se agregará como activa. Al guardarla podrás registrar su pago, agregar
                  a sus técnicos y cargar su logotipo.
                </Typography>
              )}
            </Box>
            <Divider />
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                px: 2,
                py: 1.5,
                bgcolor: 'background.default',
              }}
            >
              <Link
                component={RouterLink}
                to={listPath('/companies')}
                className="touch-target"
                sx={{ fontSize: 13 }}
              >
                Cancelar
              </Link>
              <Button
                type="submit"
                variant="contained"
                loading={formLoading}
                disabled={loadingRecord}
              >
                {isEdit ? 'Guardar cambios' : 'Agregar empresa'}
              </Button>
            </Box>
          </Postbox>
        </Grid>
      </Grid>
    </Box>
  );
}
