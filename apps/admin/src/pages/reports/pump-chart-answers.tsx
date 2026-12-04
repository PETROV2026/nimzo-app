import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import {
  type FormValues,
  pumpChartData,
  pumpChartSeries,
  pumpChartSvg,
  pumpRunCells,
  pumpRunColumns,
  pumpVerdictText,
} from '@nimzo/shared';
import { useMemo } from 'react';

import { Notice } from '@/components/notice';

import { AnswerTable } from './answer-tables';

const minimumColumn = pumpRunColumns.indexOf('Mínimo (PSI)');

function Legend() {
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, columnGap: 3 }}>
      {Object.values(pumpChartSeries).map((item) => (
        <Stack key={item.label} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Box
            aria-hidden
            sx={{
              width: 28,
              borderTop: `3px ${item.dashed ? 'dashed' : 'solid'} ${item.color}`,
            }}
          />
          <Typography variant="body2">{item.label}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

export function PumpChartAnswers({ title, values }: { title: string; values: FormValues }) {
  const data = useMemo(() => pumpChartData(values), [values]);
  const src = useMemo(
    () =>
      data ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pumpChartSvg(data))}` : null,
    [data],
  );

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" component="h4" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {!data || !src ? (
        <Typography color="text.secondary">Sin datos para la gráfica</Typography>
      ) : (
        <Stack spacing={2}>
          <Box
            component="img"
            src={src}
            alt={`Curva de desempeño, flujo contra presión, con ${data.runs.length} corridas`}
            sx={{ display: 'block', width: '100%', maxWidth: 760 }}
          />
          <Legend />
          {data.runs.length > 0 ? (
            <AnswerTable
              head={pumpRunColumns.map((column) => (
                <TableCell key={column}>{column}</TableCell>
              ))}
            >
              {data.runs.map((run) => {
                const cells = pumpRunCells(run);
                return (
                  <TableRow key={run.id}>
                    {cells.slice(0, -1).map((cell, index) => (
                      <TableCell
                        key={index}
                        sx={
                          index === minimumColumn
                            ? { color: 'error.main', fontWeight: 600 }
                            : undefined
                        }
                      >
                        {cell}
                      </TableCell>
                    ))}
                    <TableCell>
                      {run.passed === undefined ? (
                        <Typography variant="body2" color="text.secondary">
                          {cells.at(-1)}
                        </Typography>
                      ) : (
                        <Chip
                          size="small"
                          color={run.passed ? 'success' : 'error'}
                          label={cells.at(-1)}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </AnswerTable>
          ) : (
            <Typography color="text.secondary">Sin corridas registradas</Typography>
          )}
          {data.verdict && (
            <Notice severity={data.verdict === 'acceptable' ? 'success' : 'warning'}>
              {pumpVerdictText(data.verdict)}
            </Notice>
          )}
        </Stack>
      )}
    </Box>
  );
}
