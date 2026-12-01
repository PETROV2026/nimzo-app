import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { useState } from 'react';

import { PhotoDialog } from '@/components/photo-dialog';
import { useSignedUrls } from '@/lib/use-signed-urls';

type PhotoGridProps = { bucket: string; paths: string[]; emptyText: string };

export function PhotoGrid({ bucket, paths, emptyText }: PhotoGridProps) {
  const { loading, urls } = useSignedUrls(bucket, paths);
  const [openUrl, setOpenUrl] = useState<string | null>(null);
  const available = urls.filter((url) => url !== null);

  if (paths.length === 0) return <Typography color="text.secondary">{emptyText}</Typography>;

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
      {paths.map((path, index) =>
        loading ? (
          <Skeleton key={path} variant="rectangular" width={200} height={200} />
        ) : urls[index] ? (
          <ButtonBase
            key={path}
            onClick={() => setOpenUrl(urls[index] ?? null)}
            aria-label={`Ampliar la imagen ${index + 1}`}
            aria-haspopup="dialog"
            sx={{ borderRadius: 1 }}
          >
            <Box
              component="img"
              src={urls[index] ?? undefined}
              alt=""
              sx={{
                display: 'block',
                width: 200,
                height: 200,
                objectFit: 'cover',
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
              }}
            />
          </ButtonBase>
        ) : (
          <Typography key={path} color="text.secondary">
            No se pudo cargar la imagen {index + 1}. Recarga la página para intentar de nuevo.
          </Typography>
        ),
      )}
      {openUrl && (
        <PhotoDialog
          urls={available}
          initialIndex={available.indexOf(openUrl)}
          onClose={() => setOpenUrl(null)}
        />
      )}
    </Box>
  );
}
