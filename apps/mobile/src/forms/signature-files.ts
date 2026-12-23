import { reportFilesBucket } from '@nimzo/shared';
import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { cachedProfileSignature } from '@/lib/profile-signature';
import { supabase } from '@/lib/supabase';
import { uploadTimeoutMs, withTimeout } from '@/lib/sync-errors';

function newSignatureFile() {
  const directory = new Directory(Paths.document, 'signatures');
  directory.create({ idempotent: true, intermediates: true });
  return new File(directory, `${randomUUID()}.png`);
}

export function saveSignaturePng(png: Uint8Array) {
  const file = newSignatureFile();
  file.write(png);
  return file.uri;
}

export function copySignatureFile(uri: string) {
  const file = newSignatureFile();
  new File(uri).copySync(file);
  return file.uri;
}

export function copyProfileSignature(path: string) {
  const cached = cachedProfileSignature(path);
  if (!cached) return null;
  const file = newSignatureFile();
  cached.copySync(file);
  return file.uri;
}

type ReportSignatures = {
  supervisorSignature: string;
  technicianSignature: string;
};

function uploadContentType(uri: string) {
  if (uri.endsWith('.pdf')) return 'application/pdf';
  return uri.endsWith('.png') ? 'image/png' : 'image/jpeg';
}

export async function uploadReportFile(path: string, uri: string) {
  const bucket = supabase.storage.from(reportFilesBucket);
  const bytes = await new File(uri).bytes();
  const { error } = await withTimeout(
    () =>
      bucket.upload(path, bytes, {
        contentType: uploadContentType(uri),
      }),
    uploadTimeoutMs,
  );
  if (!error) return;
  const { data: alreadyUploaded } = await withTimeout(() => bucket.exists(path));
  if (!alreadyUploaded) throw error;
}

export async function uploadReportSignatures(
  technicianId: string,
  reportId: string,
  { supervisorSignature, technicianSignature }: ReportSignatures,
) {
  const folder = `${technicianId}/${reportId}`;
  const paths = {
    supervisorSignaturePath: `${folder}/${new File(supervisorSignature).name}`,
    technicianSignaturePath: `${folder}/${new File(technicianSignature).name}`,
  };
  await Promise.all([
    uploadReportFile(paths.supervisorSignaturePath, supervisorSignature),
    uploadReportFile(paths.technicianSignaturePath, technicianSignature),
  ]);
  return paths;
}
