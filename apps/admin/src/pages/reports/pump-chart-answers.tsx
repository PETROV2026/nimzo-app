import Box from '@mui/material/Box';
import { styled } from '@mui/material/styles';
import { type FormValues, pumpChartHtml, reportColors } from '@nimzo/shared';

const ChartBox = styled(Box)(({ theme }) => ({
  marginTop: theme.spacing(2),
  '& h4': { ...theme.typography.subtitle2, margin: theme.spacing(0, 0, 1) },
  '& svg': { display: 'block', maxWidth: 760 },
  '& table': { width: '100%', borderCollapse: 'collapse', margin: theme.spacing(2, 0) },
  '& th, & td': {
    padding: theme.spacing(0.75),
    borderBottom: `1px solid ${theme.palette.divider}`,
    textAlign: 'left',
  },
  '& th small': { display: 'block', fontWeight: 400 },
  '& .chip': {
    display: 'inline-block',
    padding: '1px 8px',
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 700,
    color: '#fff',
  },
  '& .chip.ok': { background: reportColors.accent },
  '& .chip.x': { background: reportColors.danger },
  '& .minimum': { color: reportColors.danger, fontWeight: 600 },
  '& .muted': { color: theme.palette.text.secondary },
  '& .verdict': { display: 'flex', gap: theme.spacing(1), alignItems: 'center' },
}));

export function PumpChartAnswers({ title, values }: { title: string; values: FormValues }) {
  const html = pumpChartHtml(values, title);
  return html ? <ChartBox dangerouslySetInnerHTML={{ __html: html }} /> : null;
}
