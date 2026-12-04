import {
  companyLogoBucket,
  companyLogoFit,
  companyLogoMaxBytes,
  companyLogoSourceProblem,
  companyLogoTypes,
} from '@nimzo/shared';

import { supabase } from '@/lib/supabase';

const extensions: Record<(typeof companyLogoTypes)[number], string> = {
  'image/png': 'png',
  'image/webp': 'webp',
};

const qualities = [0.9, 0.75, 0.6];

export const companyLogoAccept = 'image/png,image/jpeg,image/webp';

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
}

export async function prepareCompanyLogo(file: File): Promise<Blob | string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return 'No fue posible leer la imagen. Selecciona un archivo PNG, JPG o WebP.';
  }
  const problem = companyLogoSourceProblem({
    type: file.type,
    width: bitmap.width,
    height: bitmap.height,
  });
  if (problem) {
    bitmap.close();
    return problem;
  }
  const size = companyLogoFit(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  for (const quality of qualities) {
    const blob = await canvasBlob(canvas, quality);
    if (blob && blob.type in extensions && blob.size <= companyLogoMaxBytes) return blob;
  }
  return 'No fue posible ajustar la imagen al tamaño del reporte. Selecciona otra imagen del logotipo.';
}

export async function uploadCompanyLogo(userId: string, logo: Blob) {
  const extension = extensions[logo.type as keyof typeof extensions];
  const path = `${userId}/logo-${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(companyLogoBucket)
    .upload(path, logo, { contentType: logo.type });
  if (error)
    throw new Error(
      'No fue posible cargar el logotipo. Verifica tu conexión e inténtalo de nuevo.',
    );
  return path;
}

export async function removeCompanyLogo(path: string) {
  await supabase.storage.from(companyLogoBucket).remove([path]);
}
