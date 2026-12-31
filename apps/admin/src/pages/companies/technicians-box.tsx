import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { Profile } from '@nimzo/shared';
import { useList } from '@refinedev/core';
import { Link as RouterLink } from 'react-router';

import { CatalogTable } from '@/components/catalog-table';
import { Postbox } from '@/components/postbox';
import { StatusChip } from '@/components/status-chip';

function TechniciansTable({ technicians }: { technicians: Profile[] }) {
  return (
    <TableContainer>
      <CatalogTable aria-label="Técnicos de la empresa">
        <TableHead>
          <TableRow>
            <TableCell>Técnico</TableCell>
            <TableCell>Correo</TableCell>
            <TableCell>Estado</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {technicians.map((technician) => (
            <TableRow
              key={technician.id}
              className={technician.is_active ? undefined : 'row-inactive'}
            >
              <TableCell>
                <Link
                  component={RouterLink}
                  to={`/users/${technician.id}/edit`}
                  sx={{ fontWeight: 600 }}
                >
                  {technician.full_name || technician.email || 'Sin nombre'}
                </Link>
              </TableCell>
              <TableCell>{technician.email ?? '—'}</TableCell>
              <TableCell>
                <StatusChip active={technician.is_active} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </CatalogTable>
    </TableContainer>
  );
}

export function TechniciansBox({ companyId }: { companyId: string }) {
  const { result, query } = useList<Profile>({
    resource: 'profiles',
    filters: [{ field: 'company_id', operator: 'eq', value: companyId }],
    sorters: [{ field: 'full_name', order: 'asc' }],
    pagination: { mode: 'off' },
  });

  return (
    <Postbox title="Técnicos" flush>
      {query.isLoading ? (
        <Box sx={{ p: 2 }}>
          <Skeleton height={40} />
          <Skeleton height={40} />
        </Box>
      ) : query.isError ? (
        <Box sx={{ p: 2 }}>
          <Alert severity="error">
            No se pudieron cargar los técnicos. Recarga la página para intentar de nuevo.
          </Alert>
        </Box>
      ) : result.data.length === 0 ? (
        <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
          Esta empresa aún no tiene técnicos.
        </Typography>
      ) : (
        <TechniciansTable technicians={result.data} />
      )}
    </Postbox>
  );
}
