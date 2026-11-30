import {
  companyLogoBucket,
  companyLogoMaxBytes,
  companyLogoMinPixels,
  companyLogoTypes,
} from '@nimzo/shared';

import { supabase } from '@/lib/supabase';

const extensions: Record<(typeof companyLogoTypes)[number], string> = {
  'image/png': 'png',
  'image/webp': 'webp',
};

async function longestSide(file: File) {
  try {
    const { width, height } = await createImageBitmap(file);
    return Math.max(width, height);
  } catch {
    return null;
  }
}

export async function validateCompanyLogo(file: File) {
  if (!(companyLogoTypes as readonly string[]).includes(file.type)) {
    return 'Usa un archivo PNG o WebP.';
  }
  if (file.size > companyLogoMaxBytes) return 'El logo pesa más de 512 KB. Reduce la imagen.';
  const side = await longestSide(file);
  if (side === null) return 'No se pudo leer la imagen. Prueba con otro archivo.';
  if (side < companyLogoMinPixels) {
    return `El logo es muy pequeño. Debe medir al menos ${companyLogoMinPixels} px de su lado más largo.`;
  }
  return null;
}

export async function uploadCompanyLogo(userId: string, file: File) {
  const extension = extensions[file.type as keyof typeof extensions];
  const path = `${userId}/logo-${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(companyLogoBucket)
    .upload(path, file, { contentType: file.type });
  if (error) throw new Error('No se pudo subir el logo. Revisa tu conexión e intenta de nuevo.');
  return path;
}

export async function removeCompanyLogo(path: string) {
  await supabase.storage.from(companyLogoBucket).remove([path]);
}