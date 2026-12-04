import Grid from '@mui/material/Grid2';
import Skeleton from '@mui/material/Skeleton';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import { reportFilesBucket } from '@nimzo/shared';

import { Postbox } from '@/components/postbox';
import { useSignedUrls } from '@/lib/use-signed-urls';

export type Signer = { path: string; name: string; role: string };

const SignatureImage = styled('img')(({ theme }) => ({
  display: 'block',
  width: '100%',
  maxWidth: 360,
  height: 'auto',
  backgroundColor: theme.palette.common.white,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: theme.shape.borderRadius,
}));

export function SignaturesBox({ signers }: { signers: Signer[] }) {
  const { loading, urls } = useSignedUrls(
    reportFilesBucket,
    signers.map((signer) => signer.path),
  );

  return (
    <Postbox title="Firmas">
      <Grid container spacing={3}>
        {signers.map((signer, index) => (
          <Grid key={signer.path} size={{ xs: 12, sm: 6 }}>
            {loading ? (
              <Skeleton variant="rectangular" height={120} />
            ) : urls[index] ? (
              <SignatureImage src={urls[index] ?? undefined} alt={`Firma de ${signer.name}`} />
            ) : (
              <Typography color="text.secondary">No se pudo cargar la firma.</Typography>
            )}
            <Typography sx={{ mt: 1, fontWeight: 600 }}>{signer.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {signer.role}
            </Typography>
          </Grid>
        ))}
      </Grid>
    </Postbox>
  );
}
