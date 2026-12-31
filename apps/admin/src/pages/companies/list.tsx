import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { toSearchText, type Company } from '@nimzo/shared';
import { useUpdate, type CrudFilter } from '@refinedev/core';
import { useDataGrid } from '@refinedev/mui';
import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';

import { useCatalogGridProps } from '@/components/catalog-grid';
import { GridEmptyState } from '@/components/grid-empty-state';
import { ListToolbar } from '@/components/list-toolbar';
import { PageHeader } from '@/components/page-header';
import { RowActions } from '@/components/row-actions';
import { SearchField } from '@/components/search-field';
import { StatusChip } from '@/components/status-chip';
import { StatusLinks } from '@/components/status-links';
import { SubscriptionChip } from '@/components/subscription/subscription-chip';
import { formatShortDay } from '@/lib/billing';
import { statusCrudFilter, statusFilters } from '@/lib/status-filter';
import { useDebouncedFilters } from '@/lib/use-debounced-filters';
import { useOptionParam, useSearchParam } from '@/lib/use-list-params';
import { theme } from '@/theme';

type CompanyRow = Company & {
  technicians?: { count: number }[];
  subscription?: { paid_until: string } | { paid_until: string }[] | null;
};

function paidUntilOf(row: CompanyRow) {
  const subscription = Array.isArray(row.subscription) ? row.subscription[0] : row.subscription;
  return subscription?.paid_until;
}

function technicianCount(row: CompanyRow) {
  const count = row.technicians?.[0]?.count ?? 0;
  if (count === 0) return 'Sin técnicos';
  return count === 1 ? '1 técnico' : `${count} técnicos`;
}

function SubscriptionCell({ paidUntil }: { paidUntil: string | undefined }) {
  return (
    <Stack spacing={0.25} sx={{ py: 1, alignItems: 'flex-start' }}>
      <SubscriptionChip paidUntil={paidUntil} />
      {paidUntil ? (
        <Typography variant="body2" color="text.secondary">
          Hasta el {formatShortDay(paidUntil)}
        </Typography>
      ) : null}
    </Stack>
  );
}

function NameCell({ company }: { company: Company }) {
  const { mutate: update, mutation } = useUpdate<Company>();
  const editTo = `/companies/${company.id}/edit`;

  function toggleActive() {
    update({
      resource: 'companies',
      id: company.id,
      values: { is_active: !company.is_active },
      mutationMode: 'undoable',
      undoableTimeout: 5000,
      successNotification: {
        type: 'success',
        message: company.is_active ? 'Empresa desactivada' : 'Empresa activada',
        description: company.name,
      },
    });
  }

  return (
    <Box sx={{ py: 1, minWidth: 0 }}>
      <Link component={RouterLink} to={editTo} sx={{ fontWeight: 600 }}>
        {company.name}
      </Link>
      <RowActions
        label={`empresa ${company.name}`}
        editTo={editTo}
        active={company.is_active}
        onToggleActive={toggleActive}
        pending={mutation.isPending}
      />
    </Box>
  );
}

export function CompanyList() {
  const gridProps = useCatalogGridProps();
  const isWide = useMediaQuery(theme.breakpoints.up('lg'));
  const [search, setSearch] = useSearchParam();
  const [status, setStatus] = useOptionParam('status', statusFilters, 'all');

  const { dataGridProps, setFilters, setCurrentPage } = useDataGrid<CompanyRow>({
    resource: 'companies',
    meta: { select: '*, technicians:profiles(count), subscription:subscriptions(paid_until)' },
    sorters: { initial: [{ field: 'name', order: 'asc' }] },
    pagination: { pageSize: 20 },
  });

  const filters: CrudFilter[] = [...statusCrudFilter(status)];
  if (search.trim()) {
    filters.push({ field: 'search_text', operator: 'contains', value: toSearchText(search) });
  }
  useDebouncedFilters({ setFilters, setCurrentPage }, filters);

  const columns = useMemo<GridColDef<CompanyRow>[]>(
    () => [
      {
        field: 'name',
        headerName: 'Empresa',
        flex: 1.4,
        minWidth: 240,
        renderCell: ({ row }) => <NameCell company={row} />,
      },
      {
        field: 'contact_email',
        headerName: 'Correo de contacto',
        flex: 1,
        minWidth: 200,
        valueFormatter: (value) => value ?? '—',
      },
      {
        field: 'contact_phone',
        headerName: 'Teléfono',
        minWidth: 140,
        sortable: false,
        valueFormatter: (value) => value ?? '—',
      },
      {
        field: 'technicians',
        headerName: 'Técnicos',
        minWidth: 120,
        sortable: false,
        valueGetter: (_, row) => technicianCount(row),
      },
      {
        field: 'subscription',
        headerName: 'Suscripción',
        minWidth: 190,
        sortable: false,
        renderCell: ({ row }) => <SubscriptionCell paidUntil={paidUntilOf(row)} />,
      },
      {
        field: 'is_active',
        headerName: 'Estado',
        minWidth: 120,
        renderCell: ({ row }) => <StatusChip active={row.is_active} />,
      },
    ],
    [],
  );

  const filtering = search.trim().length > 0 || status !== 'all';
  const emptyState = filtering ? (
    <GridEmptyState
      title="No se encontraron empresas"
      description="Prueba con otro nombre o cambia los filtros."
    />
  ) : (
    <GridEmptyState
      title="Aún no hay empresas"
      description="Agrega la primera con el botón de arriba."
    />
  );

  return (
    <>
      <PageHeader
        title="Empresas"
        action={
          <Button component={RouterLink} to="/companies/create" variant="outlined" size="small">
            Agregar empresa
          </Button>
        }
      />

      <ListToolbar>
        <StatusLinks
          resource="companies"
          value={status}
          onChange={setStatus}
          labels={{ all: 'Todas', active: 'Activas', inactive: 'Inactivas' }}
        />
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Buscar empresas"
          label="Buscar empresas por nombre o correo"
        />
      </ListToolbar>

      <Paper variant="outlined">
        <DataGrid
          {...dataGridProps}
          {...gridProps}
          columns={columns}
          columnVisibilityModel={{ contact_email: isWide, contact_phone: isWide }}
          slots={{ noRowsOverlay: () => emptyState, noResultsOverlay: () => emptyState }}
        />
      </Paper>
    </>
  );
}
