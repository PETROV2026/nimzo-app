import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { appRelease, appReleaseFileProblem } from '@nimzo/shared';
import { useNotification } from '@refinedev/core';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { DetailItem } from '@/components/detail-item';
import { PageHeader } from '@/components/page-header';
import { Postbox } from '@/components/postbox';
import { supabase } from '@/lib/supabase';

type PublishedRelease = { size: number; updatedAt: string } | null;

const folder = appRelease.path.slice(0, appRelease.path.lastIndexOf('/'));
const fileName = appRelease.path.slice(appRelease.path.lastIndexOf('/') + 1);

const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short' });

function megabytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toLocaleString('es-MX', { maximumFractionDigits: 1 })} MB`;
}

async function loadRelease(): Promise<PublishedRelease> {
  const { data, error } = await supabase.storage
    .from(appRelease.bucket)
    .list(folder, { search: fileName, limit: 10 });
  if (error) throw error;
  const file = data.find((item) => item.name === fileName);
  if (!file) return null;
  return {
    size: Number((file.metadata as { size?: number } | null)?.size ?? 0),
    updatedAt: file.updated_at ?? file.created_at ?? '',
  };
}

export function ToolsAppRelease() {
  const { open: notify } = useNotification();
  const input = useRef<HTMLInputElement>(null);
  const releaseQuery = useQuery({ queryKey: ['app-release'], queryFn: loadRelease });
  const release = releaseQuery.data;
  const [pending, setPending] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const fileProblem = appReleaseFileProblem(file);
    setProblem(fileProblem);
    if (!fileProblem) setPending(file);
  }

  async function publish() {
    if (!pending) return;
    setUploading(true);
    const { error } = await supabase.storage
      .from(appRelease.bucket)
      .upload(appRelease.path, pending, {
        upsert: true,
        contentType: appRelease.mimeType,
        cacheControl: '0',
      });
    setUploading(false);
    setPending(null);
    if (error) {
      setProblem(
        'No fue posible subir la versión nueva. Verifica tu conexión e inténtalo de nuevo.',
      );
      return;
    }
    setProblem(null);
    notify?.({ type: 'success', message: 'Versión publicada' });
    await releaseQuery.refetch();
  }

  async function download() {
    setDownloading(true);
    const { data, error } = await supabase.storage
      .from(appRelease.bucket)
      .createSignedUrl(appRelease.path, 60, { download: appRelease.fileName });
    setDownloading(false);
    if (error) {
      setProblem('No fue posible descargar la versión publicada. Inténtalo de nuevo.');
      return;
    }
    window.location.assign(data.signedUrl);
  }

  const downloadPage = `${window.location.origin}/descargar`;

  return (
    <>
      <PageHeader
        title="App Android"
        description="El archivo de la app que descargan los técnicos al activar su cuenta o desde la página de descarga."
      />

      <Stack spacing={2.5} sx={{ maxWidth: 720 }}>
        <Postbox title="Versión publicada">
          {releaseQuery.isError ? (
            <Alert severity="error">
              No fue posible consultar la versión publicada. Verifica tu conexión y recarga la
              página.
            </Alert>
          ) : release === undefined ? (
            <Skeleton height={96} />
          ) : release === null ? (
            <Alert severity="warning">
              Todavía no hay una versión publicada. Los técnicos no pueden descargar la app hasta
              que subas una.
            </Alert>
          ) : (
            <Box>
              <DetailItem label="Publicada">
                {dateTime.format(new Date(release.updatedAt))}
              </DetailItem>
              <DetailItem label="Tamaño">{megabytes(release.size)}</DetailItem>
              <Button
                variant="outlined"
                startIcon={<DownloadOutlined />}
                onClick={download}
                disabled={downloading}
                sx={{ mt: 2 }}
              >
                {downloading ? 'Preparando…' : 'Descargar'}
              </Button>
            </Box>
          )}
        </Postbox>

        <Postbox title="Publicar una versión nueva">
          <Stack spacing={2}>
            <Typography color="text.secondary">
              Selecciona el archivo .apk de release. Reemplaza a la versión publicada: los técnicos
              que la descarguen desde ahora recibirán la nueva.
            </Typography>
            {problem ? <Alert severity="error">{problem}</Alert> : null}
            {uploading ? (
              <Box role="status">
                <Typography sx={{ mb: 1 }}>
                  Subiendo {pending?.name} ({pending ? megabytes(pending.size) : ''}). Puede tardar
                  unos minutos; no cierres esta página.
                </Typography>
                <LinearProgress />
              </Box>
            ) : null}
            <Box>
              <input
                ref={input}
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                hidden
                onChange={chooseFile}
              />
              <Button
                variant="contained"
                startIcon={<UploadFileOutlined />}
                onClick={() => input.current?.click()}
                disabled={uploading}
              >
                Seleccionar archivo .apk
              </Button>
            </Box>
            <Typography variant="body2" color="text.secondary">
              Después de publicarla, avisa a los técnicos que descarguen la versión nueva desde{' '}
              {downloadPage}. La app no se actualiza sola.
            </Typography>
          </Stack>
        </Postbox>
      </Stack>

      <ConfirmDialog
        open={pending !== null && !uploading}
        title="¿Publicar esta versión?"
        confirmLabel="Publicar"
        onConfirm={publish}
        onClose={() => setPending(null)}
      >
        Se publicará {pending?.name} ({pending ? megabytes(pending.size) : ''}) y reemplazará a la
        versión actual, que no se puede recuperar desde el panel.
      </ConfirmDialog>
    </>
  );
}
