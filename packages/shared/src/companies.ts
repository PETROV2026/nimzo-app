import { z } from 'zod';

import type { Tables } from './database.types';
import { optionalText } from './form-fields';
import { isValidPhone } from './phone';

export type Company = Tables<'companies'>;

export const companyFormSchema = z.object({
  name: z.string().trim().min(1, 'Ingresa el nombre de la empresa'),
  contact_email: optionalText.refine(
    (value) => value === null || z.email().safeParse(value).success,
    { error: 'Ingresa un correo válido' },
  ),
  contact_phone: optionalText.refine((value) => value === null || isValidPhone(value), {
    error: 'Escribe un teléfono válido, por ejemplo 81 1234 5678',
  }),
  is_active: z.boolean(),
});

export type CompanyFormInput = z.input<typeof companyFormSchema>;
