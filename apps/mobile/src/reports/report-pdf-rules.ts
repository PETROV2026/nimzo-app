import { formatFolio } from '../../../../packages/shared/src/report.ts';
import { photoFiles, withBucketPaths } from './report-rules.ts';

export type PdfSource = 'saved-copy' | 'device' | 'cloud' | 'offline';

export function reportPdfName(folio: number, clientName: string | null | undefined) {
  const client = (clientName ?? '')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = client
    ? `Reporte ${formatFolio(folio)} - ${client}`
    : `Reporte ${formatFolio(folio)}`;
  return `${base.slice(0, 120).trim()}.pdf`;
}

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
