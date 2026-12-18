import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { supportEmail } from '@nimzo/shared';

import { Notice } from '@/components/notice';
import { tokens } from '@/theme';

const steps = [
  'Abre esta página desde la tableta y descarga el archivo.',
  'Abre el archivo descargado. Si Android lo pide, permite instalar apps de este origen.',
  'Abre Nimzo e inicia sesión con tu correo y tu contraseña.',
];

export function AppDownload({ url }: { url: string | null }) {
  if (!url) {
    return (
      <Notice severity="warning" title="La app todavía no está disponible para descargar">
        Escríbenos a {supportEmail} y te ayudamos a instalarla.
      </Notice>
    );
  }

  return (
    <Box>
      <Button
        component="a"
        href={url}
        download
        variant="contained"
        size="large"
        fullWidth
        startIcon={<DownloadOutlined />}
        sx={{ minHeight: 56 }}
      >
        Descargar Nimzo para Android
      </Button>
      <Typography sx={{ fontSize: 14, color: tokens.muted, mt: 1 }}>
        El botón funciona durante 10 minutos.
      </Typography>
      <Box component="ol" sx={{ pl: 2.5, mt: 3, mb: 0, '& li': { mb: 1 } }}>
        {steps.map((step) => (
          <li key={step}>
            <Typography>{step}</Typography>
          </li>
        ))}
      </Box>
    </Box>
  );
}
