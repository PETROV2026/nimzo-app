import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { photoPath, reportFilesBucket } from '@nimzo/shared';
import { createContext, use } from 'react';

import { PhotoGrid } from '@/components/photo-grid';

export const PhotoFolder = createContext<string | null>(null);

function uploadedPaths(value: unknown, folder: string | null) {
  const photos: unknown[] = Array.isArray(value) ? value : [];
  const paths = folder ? photos.flatMap((photo) => photoPath(photo, folder) ?? []) : [];
  return { paths, pending: photos.length - paths.length };
}

export function PhotoAnswers({ label, value }: { label: string; value: unknown }) {
  const { paths, pending } = uploadedPaths(value, use(PhotoFolder));
  return (
    <Box sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
      <Typography sx={{ mb: 1 }}>{label}</Typography>
      {(paths.length > 0 || pending === 0) && (
        <PhotoGrid bucket={reportFilesBucket} paths={paths} emptyText="Sin fotos" />
      )}
      {pending > 0 && (
        <Typography color="text.secondary" sx={{ mt: 1 }}>
          {pending === 1 ? '1 foto pendiente de subir' : `${pending} fotos pendientes de subir`}
        </Typography>
      )}
    </Box>
  );
}
