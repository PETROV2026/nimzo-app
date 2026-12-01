import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { reportFilesBucket } from '@nimzo/shared';

import { PhotoGrid } from '@/components/photo-grid';

function uploadedPaths(value: unknown) {
  const photos: unknown[] = Array.isArray(value) ? value : [];
  const paths = photos.flatMap((photo) =>
    photo && typeof photo === 'object' && 'path' in photo && typeof photo.path === 'string'
      ? [photo.path]
      : [],
  );
  return { paths, pending: photos.length - paths.length };
}

export function PhotoAnswers({ label, value }: { label: string; value: unknown }) {
  const { paths, pending } = uploadedPaths(value);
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
