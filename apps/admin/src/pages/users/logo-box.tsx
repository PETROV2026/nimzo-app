import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import { alpha, styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import { companyLogoBucket, type Profile } from '@nimzo/shared';
import { useUpdate } from '@refinedev/core';
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { Postbox } from '@/components/postbox';
import {
  companyLogoAccept,
  prepareCompanyLogo,
  removeCompanyLogo,
  uploadCompanyLogo,
} from '@/lib/company-logos';
import { useSignedUrls } from '@/lib/use-signed-urls';

const logoSize = { width: 180, height: 64 };

const DropZone = styled(Box, { shouldForwardProp: (prop) => prop !== 'over' })<{
  over: boolean;
}>(({ theme, over }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(2),
  minHeight: 120,
  padding: theme.spacing(2, 2.5),
  border: `2px dashed ${over ? theme.palette.primary.main : theme.palette.secondary.light}`,
  borderRadius: theme.shape.borderRadius,
  backgroundColor: over ? alpha(theme.palette.primary.light, 0.08) : theme.palette.action.hover,
  color: over ? theme.palette.primary.main : theme.palette.text.secondary,
  cursor: 'pointer',
  transition: theme.transitions.create(['border-color', 'background-color']),
  '&:focus-visible': {
    outline: `3px solid ${theme.palette.warning.main}`,
    outlineOffset: 2,
  },
}));

const Sheet = styled(Box, { shouldForwardProp: (prop) => prop !== 'over' })<{ over: boolean }>(
  ({ theme, over }) => ({
    overflow: 'hidden',
    border: `1px solid ${over ? theme.palette.primary.main : theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.background.paper,
    transition: theme.transitions.create('border-color'),
  }),
);

const GhostLine = styled(Box)(({ theme }) => ({
  height: 8,
  borderRadius: 4,
  backgroundColor: theme.palette.action.hover,
}));

function Letterhead({
  logo,
  name,
  phone,
}: {
  logo: ReactNode;
  name: string;
  phone: string | null;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 2.5,
        mx: 1.5,
        py: 1.75,
        px: 1,
        borderBottom: 1,
        borderColor: 'text.primary',
      }}
    >
      <Box sx={{ ...logoSize, display: 'flex', alignItems: 'center', position: 'relative' }}>
        {logo}
      </Box>
      <Box sx={{ flex: 1, minWidth: 120 }}>
        <Typography sx={{ fontWeight: 600 }} noWrap>
          {name}
        </Typography>
        {phone && (
          <Typography variant="body2" color="text.secondary">
            {phone}
          </Typography>
        )}
      </Box>
      <Box sx={{ textAlign: 'right' }}>
        <Typography variant="body2" color="text.secondary">
          Reporte de servicio
        </Typography>
        <Typography sx={{ fontWeight: 700 }}>Folio 000123</Typography>
      </Box>
    </Box>
  );
}

type LogoBoxProps = { userId: string; path: string | null; name: string; phone: string | null };

export function LogoBox({ userId, path, name, phone }: LogoBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { mutateAsync: updateProfile } = useUpdate<Profile>();
  const { loading, urls } = useSignedUrls(companyLogoBucket, path ? [path] : []);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const url = urls[0] ?? null;

  useEffect(
    () => () => {
      if (pending) URL.revokeObjectURL(pending);
    },
    [pending],
  );

  async function save(nextPath: string | null) {
    await updateProfile({
      resource: 'profiles',
      id: userId,
      values: { logo_path: nextPath },
      successNotification: {
        type: 'success',
        message: nextPath ? 'Logotipo guardado' : 'Logotipo eliminado',
      },
      errorNotification: { type: 'error', message: 'No fue posible guardar el logotipo' },
    });
    if (path) void removeCompanyLogo(path);
  }

  async function handleFile(file: File | undefined) {
    if (!file || busy) return;
    setError(null);
    setBusy(true);
    try {
      const prepared = await prepareCompanyLogo(file);
      if (typeof prepared === 'string') return setError(prepared);
      setPending(URL.createObjectURL(prepared));
      const uploaded = await uploadCompanyLogo(userId, prepared).catch((uploadError: Error) => {
        setError(uploadError.message);
        return null;
      });
      if (!uploaded) return;
      await save(uploaded).catch(() => removeCompanyLogo(uploaded));
    } finally {
      setBusy(false);
      setPending(null);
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

  const choose = () => inputRef.current?.click();
  const dropProps = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      if (!busy) setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      void handleFile(event.dataTransfer.files[0]);
    },
  };

  const shown = pending ?? url;
  const hasLogo = Boolean(path || pending);

  return (
    <Postbox title="Logotipo de la empresa">
      <Box
        component="input"
        ref={inputRef}
        type="file"
        accept={companyLogoAccept}
        className="visually-hidden"
        tabIndex={-1}
        onChange={(event) => void handleFile(event.currentTarget.files?.[0])}
      />
      {hasLogo ? (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Sheet over={over} {...dropProps}>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                px: 2,
                py: 1,
                bgcolor: 'action.hover',
                borderBottom: 1,
                borderColor: 'divider',
              }}
            >
              {over
                ? 'Suelta la imagen para reemplazar el logotipo'
                : 'Vista previa en sus reportes'}
            </Typography>
            <Letterhead
              name={name}
              phone={phone}
              logo={
                loading && !pending ? (
                  <Skeleton variant="rectangular" {...logoSize} />
                ) : (
                  <>
                    {shown ? (
                      <Box
                        component="img"
                        src={shown}
                        alt="Logotipo de la empresa"
                        sx={{ ...logoSize, objectFit: 'contain', objectPosition: 'left center' }}
                      />
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        No fue posible mostrar el logotipo
                      </Typography>
                    )}
                    {pending && (
                      <Box
                        role="status"
                        sx={{
                          position: 'absolute',
                          inset: -4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 1,
                          borderRadius: 1,
                          bgcolor: (theme) => alpha(theme.palette.background.paper, 0.8),
                          color: 'primary.main',
                          fontWeight: 600,
                          fontSize: 13,
                        }}
                      >
                        <CircularProgress size={16} color="inherit" />
                        Guardando…
                      </Box>
                    )}
                  </>
                )
              }
            />
            <Box sx={{ display: 'grid', gap: 1, px: 2, pt: 1.75, pb: 2.25 }} aria-hidden>
              <GhostLine sx={{ width: '58%', height: 12 }} />
              <GhostLine sx={{ width: '86%' }} />
              <GhostLine sx={{ width: '72%' }} />
            </Box>
          </Sheet>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<UploadFileOutlined fontSize="small" />}
              onClick={choose}
              disabled={busy}
            >
              Cambiar logotipo
            </Button>
            {path && !busy && (
              <Link
                component="button"
                type="button"
                onClick={() => setConfirming(true)}
                className="touch-target"
                sx={{ fontSize: 13, color: 'error.main' }}
              >
                Eliminar logotipo
              </Link>
            )}
          </Box>
        </Box>
      ) : (
        <DropZone
          over={over}
          role="button"
          tabIndex={0}
          aria-label="Cargar logotipo"
          aria-busy={busy}
          onClick={choose}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              choose();
            }
          }}
          {...dropProps}
        >
          {busy ? <CircularProgress size={32} /> : <UploadFileOutlined sx={{ fontSize: 34 }} />}
          <Box>
            <Typography sx={{ fontWeight: 600, color: 'text.primary' }}>
              {over
                ? 'Suelta la imagen para cargarla'
                : 'Arrastra aquí el logotipo o haz clic para seleccionarlo'}
            </Typography>
            <Typography variant="body2">
              Formatos PNG, JPG o WebP. Se ajustará automáticamente al tamaño del reporte.
            </Typography>
          </Box>
        </DropZone>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {error}
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        Se muestra en el encabezado de sus reportes en PDF. El técnico también puede modificarlo
        desde Perfil en la app.
      </Typography>
      <ConfirmDialog
        open={confirming}
        title="¿Eliminar el logotipo?"
        confirmLabel="Eliminar logotipo"
        destructive
        loading={busy}
        onConfirm={remove}
        onClose={() => setConfirming(false)}
      >
        Sus próximos reportes en PDF se generarán sin logotipo hasta que se cargue uno nuevo.
      </ConfirmDialog>
    </Postbox>
  );
}
