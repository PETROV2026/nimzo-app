export const companyLogoBucket = 'company-logos';
export const companyLogoMaxBytes = 524288;
export const companyLogoMinPixels = 300;
export const companyLogoTypes = ['image/png', 'image/webp'] as const;

export type CompanyLogoFile = { type: string; bytes: number; width: number; height: number };

export function companyLogoProblem({ type, bytes, width, height }: CompanyLogoFile) {
  if (!(companyLogoTypes as readonly string[]).includes(type))
    return 'El archivo debe estar en formato PNG o WebP.';
  if (bytes > companyLogoMaxBytes)
    return 'El logotipo pesa más de 512 KB. Reduce el tamaño de la imagen.';
  if (Math.max(width, height) < companyLogoMinPixels) {
    return `El logotipo es demasiado pequeño. Debe medir al menos ${companyLogoMinPixels} px en su lado más largo.`;
  }
  return null;
}

export const companyLogoMaxPixels = 1000;
export const companyLogoSourceTypes = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export function companyLogoSourceProblem({ type, width, height }: Omit<CompanyLogoFile, 'bytes'>) {
  if (!(companyLogoSourceTypes as readonly string[]).includes(type)) {
    return 'Selecciona una imagen en formato PNG, JPG o WebP.';
  }
  if (Math.max(width, height) < companyLogoMinPixels) {
    return `El logotipo es demasiado pequeño. Debe medir al menos ${companyLogoMinPixels} px en su lado más largo.`;
  }
  return null;
}

export function companyLogoFit(width: number, height: number) {
  const scale = Math.min(1, companyLogoMaxPixels / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
