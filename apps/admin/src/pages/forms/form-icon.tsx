import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import Box from '@mui/material/Box';

import { formIconUrl } from '@/lib/form-icons';
import { tokens } from '@/theme';

type FormIconProps = {
  path: string | null | undefined;
  size?: number;
  fallbackColor?: string;
};

export function FormIcon({ path, size = 40, fallbackColor = tokens.teal }: FormIconProps) {
  const url = formIconUrl(path);
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        color: fallbackColor,
      }}
    >
      {url ? (
        <Box
          component="img"
          src={url}
          alt=""
          loading="lazy"
          sx={{ width: size, height: size, objectFit: 'contain' }}
        />
      ) : (
        <DescriptionOutlined sx={{ fontSize: size * 0.8 }} />
      )}
    </Box>
  );
}
