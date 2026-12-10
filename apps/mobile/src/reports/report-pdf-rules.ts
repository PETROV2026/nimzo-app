import { photoFiles, withBucketPaths } from './report-rules.ts';

export type PdfSource = 'saved-copy' | 'device' | 'cloud' | 'offline';

function fileName(uri: string) {
  return uri.slice(uri.lastIndexOf('/') + 1);
}

export function localPhotoSources(answers: unknown, folder: string) {
  const sources = new Map<string, string>();
  for (const uri of photoFiles(answers)) {
    const path = `${folder}/${fileName(uri)}`;
    if (!sources.has(path)) sources.set(path, uri);
  }
  return [...sources].map(([path, uri]) => ({ path, uri }));
}

export function pdfAnswers(answers: unknown, folder: string) {
  return withBucketPaths(answers, folder);
}

export function imageMimeType(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export function dataUrl(mimeType: string, base64: string) {
  return `data:${mimeType};base64,${base64}`;
}

export function pdfSource({
  hasLocalCopy,
  isDemo,
  online,
}: {
  hasLocalCopy: boolean;
  isDemo: boolean;
  online: boolean;
}): PdfSource {
  if (hasLocalCopy) return 'saved-copy';
  if (isDemo) return 'device';
  return online ? 'cloud' : 'offline';
}

export const pdfPhotoMaxSide = 600;

export async function mapWithLimit<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index] as T, index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
