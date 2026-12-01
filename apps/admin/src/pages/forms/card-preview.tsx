import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

import { Postbox } from '@/components/postbox';
import { tokens } from '@/theme';

import { FormIcon } from './form-icon';

type CardPreviewProps = {
  name: string;
  subtitle: string | null | undefined;
  iconPath: string | null;
};

const clamp = (lines: number) => ({
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: lines,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
});

export function CardPreview({ name, subtitle, iconPath }: CardPreviewProps) {
  return (
    <Postbox title="Vista previa en la app">
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
        <Box
          role="img"
          aria-label={`Vista previa de la tarjeta: ${[name || 'Nombre del formato', subtitle].filter(Boolean).join(', ')}`}
          sx={{
            width: 272,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 1,
            px: 1.5,
            py: 2,
            border: 1,
            borderColor: 'divider',
            borderRadius: 4,
            bgcolor: 'background.paper',
            textAlign: 'center',
          }}
        >
          <Box sx={{ width: 128, height: 128, display: 'grid', placeItems: 'center' }}>
            <FormIcon path={iconPath} size={124} fallbackColor={tokens.gray} />
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5 }}>
            <Typography
              aria-hidden
              sx={{
                fontSize: 18,
                fontWeight: 700,
                lineHeight: '24px',
                color: 'text.primary',
                ...clamp(2),
              }}
            >
              {name || 'Nombre del formato'}
            </Typography>
            {subtitle && (
              <Typography
                aria-hidden
                sx={{ fontSize: 16, fontWeight: 600, color: tokens.tealStrong, ...clamp(1) }}
              >
                {subtitle}
              </Typography>
            )}
          </Box>
        </Box>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        Así verán los técnicos este formato en Servicios, al iniciar un servicio en la app.
      </Typography>
    </Postbox>
  );
}
