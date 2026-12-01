import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import { companyLogoBucket, companyLogoMinPixels, type Profile } from '@nimzo/shared';
import { useUpdate } from '@refinedev/core';
import { useRef, useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { Postbox } from '@/components/postbox';
import { removeCompanyLogo, uploadCompanyLogo, validateCompanyLogo } from '@/lib/company-logos';
import { useSignedUrls } from '@/lib/use-signed-urls';

const LogoFrame = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 220,
  height: 110,
  padding: theme.spacing(1),
  overflow: 'hidden',
  border: `1px dashed ${theme.palette.divider}`,
  borderRadius: theme.shape.borderRadius,
}));

export function LogoBox({ userId, path }: { userId: string; path: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { mutateAsync: updateProfile } = useUpdate<Profile>();
  const { loading, urls } = useSignedUrls(companyLogoBucket, path ? [path] : []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const url = urls[0] ?? null;

  async function save(nextPath: string | null) {
    await updateProfile({
      resource: 'profiles',
      id: userId,
      values: { logo_path: nextPath },
      successNotification: {
        type: 'success',
        message: nextPath ? 'Logo guardado' : 'Logo quitado',
      },
      errorNotification: { type: 'error', message: 'No se pudo guardar el logo' },
    });
    if (path) void removeCompanyLogo(path);
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const problem = await validateCompanyLogo(file);
      if (problem) return setError(problem);
      const uploaded = await uploadCompanyLogo(userId, file).catch((uploadError: Error) => {
        setError(uploadError.message);
        return null;
      });
      if (!uploaded) return;
      await save(uploaded).catch(() => removeCompanyLogo(uploaded));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await save(null);
      setConfirming(false);
    } catch {
      return;
    } finally {
      setBusy(false);
    }
  }

  return (
    <Postbox title="Logo de la empresa">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
        <LogoFrame>
          {loading ? (
            <Skeleton variant="rectangular" width="100%" height="100%" />
          ) : url ? (
            <Box
              component="img"
              src={url}
              alt="Logo de la empresa"
              sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          ) : (
            <Typography variant="body2" color="text.secondary">
              Sin logo
            </Typography>
          )}
        </LogoFrame>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
          <Box
            component="input"
            ref={inputRef}
            type="file"
            accept="image/png,image/webp"
            className="visually-hidden"
            tabIndex={-1}
            onChange={(event) => void handleFile(event.currentTarget.files?.[0])}
          />
          <Button
            variant="outlined"
            size="small"
            startIcon={<UploadFileOutlined fontSize="small" />}
            onClick={() => inputRef.current?.click()}
            loading={busy}
          >
            {path ? 'Reemplazar logo' : 'Subir logo'}
          </Button>
          {path && !busy && (
            <Link
              component="button"
              type="button"
              onClick={() => setConfirming(true)}
              className="touch-target"
              sx={{ fontSize: 13, color: 'error.main' }}
            >
              Quitar logo
            </Link>
          )}
        </Box>
      </Box>
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {error}
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        Aparece en el encabezado de sus reportes en PDF. PNG o WebP de hasta 512 KB y al menos{' '}
        {companyLogoMinPixels} px de su lado más largo. El técnico también puede cambiarlo desde
        Perfil en la app.
      </Typography>
      <ConfirmDialog
        open={confirming}
        title="¿Quitar el logo?"
        confirmLabel="Quitar logo"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setConfirming(false)}
      >
        Sus próximos reportes en PDF saldrán sin logo hasta que suba otro.
      </ConfirmDialog>
    </Postbox>
  );
}
