import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

type GridEmptyStateProps = { title: string; description: string; action?: ReactNode };

export function GridEmptyState({ title, description, action }: GridEmptyStateProps) {
  return (
    <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', p: 4, textAlign: 'center' }}>
      <Box>
        <Typography sx={{ fontWeight: 600 }} gutterBottom>
          {title}
        </Typography>
        <Typography color="text.secondary">{description}</Typography>
        {action && <Box sx={{ mt: 2 }}>{action}</Box>}
      </Box>
    </Box>
  );
}
