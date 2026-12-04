export const companyLogoBucket = 'company-logos';
export const companyLogoMaxBytes = 524288;
export const companyLogoMinPixels = 300;
export const companyLogoTypes = ['image/png', 'image/webp'] as const;

export type CompanyLogoFile = { type: string; bytes: number; width: number; height: number };

export function companyLogoProblem({ type, bytes, width, height }: CompanyLogoFile) {
  if (!(companyLogoTypes as readonly string[]).includes(type)) return 'Usa un archivo PNG o WebP.';
  if (bytes > companyLogoMaxBytes) return 'El logo pesa más de 512 KB. Reduce la imagen.';
  if (Math.max(width, height) < companyLogoMinPixels) {
    return `El logo es muy pequeño. Debe medir al menos ${companyLogoMinPixels} px de su lado más largo.`;
  }
  return null;
}
