import { companyLogoBucket, companyLogoProblem, companyLogoTypes } from '@nimzo/shared';

import { supabase } from '@/lib/supabase';

const extensions: Record<(typeof companyLogoTypes)[number], string> = {
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function validateCompanyLogo(file: File) {
  try {
    const { width, height } = await createImageBitmap(file);
    return companyLogoProblem({ type: file.type, bytes: file.size, width, height });
  } catch {
    return 'No se pudo leer la imagen. Prueba con otro archivo.';
  }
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
