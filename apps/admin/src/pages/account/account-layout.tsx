import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import logoColor from '@nimzo/brand/logos/logo-horizontal-color.webp';
import type { ReactNode } from 'react';

import { tokens } from '@/theme';

type AccountLayoutProps = {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
};

export function AccountLayout({ title, description, children }: AccountLayoutProps) {
  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        bgcolor: tokens.canvas,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        px: 2,
        py: 4,
      }}
    >
      <Paper
        sx={{
          width: '100%',
          maxWidth: 520,
          borderRadius: 4,
          px: { xs: 3, sm: 6 },
          py: { xs: 4, sm: 6 },
          boxShadow: '0 24px 60px rgba(52, 48, 53, 0.14), 0 2px 8px rgba(52, 48, 53, 0.06)',
        }}
      >
        <Box component="img" src={logoColor} alt="Nimzo" sx={{ height: 44, mb: 4 }} />
        <Typography
          component="h1"
          sx={{ fontSize: 28, lineHeight: 1.25, fontWeight: 700, mb: description ? 1.5 : 3 }}
        >
          {title}
        </Typography>
        {description ? (
          <Typography component="div" sx={{ fontSize: 16, color: tokens.gray, mb: 3 }}>
            {description}
          </Typography>
        ) : null}
        {children}
      </Paper>
    </Box>
  );
}
