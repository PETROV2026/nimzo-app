import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { mexicoToday, subscriptionStage, type Profile } from '@nimzo/shared';
import { useList } from '@refinedev/core';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';

import { CatalogTable } from '@/components/catalog-table';
import { Postbox } from '@/components/postbox';
import { StatusChip } from '@/components/status-chip';
import { AddTechnicianDialog } from '@/components/subscription/add-technician-dialog';
import { RegisterPaymentDialog } from '@/components/subscription/register-payment-dialog';
import { useCompanySubscription } from '@/components/subscription/use-subscriptions';
import { formatLastSignIn } from '@/pages/users/format';

function TechniciansTable({ technicians }: { technicians: Profile[] }) {
  return (
    <TableContainer>
      <CatalogTable aria-label="Técnicos de la empresa">
        <TableHead>
          <TableRow>
            <TableCell>Técnico</TableCell>
            <TableCell>Último acceso</TableCell>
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
                {technician.email ? (
                  <Typography variant="body2" color="text.secondary">
                    {technician.email}
                  </Typography>
                ) : null}
              </TableCell>
              <TableCell>{formatLastSignIn(technician.last_sign_in_at)}</TableCell>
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

export function TechniciansBox({
  companyId,
  companyName,
}: {
  companyId: string;
  companyName: string;
}) {
  const [adding, setAdding] = useState(false);
  const subscriptionQuery = useCompanySubscription(companyId);
  const subscription = subscriptionQuery.data?.subscription;
  const paidUntil =
    subscription && subscriptionStage(subscription.paid_until, mexicoToday()) !== 'deactivated'
      ? subscription.paid_until
      : null;
  const { result, query } = useList<Profile>({
    resource: 'profiles',
    filters: [{ field: 'company_id', operator: 'eq', value: companyId }],
    sorters: [{ field: 'full_name', order: 'asc' }],
    pagination: { mode: 'off' },
  });
  const technicians = result.data;
  const needsPayment = subscriptionQuery.isSuccess && !paidUntil;

  return (
    <Postbox
      title={technicians.length > 0 ? `Técnicos (${technicians.length})` : 'Técnicos'}
      flush
      action={
        <Button
          variant="outlined"
          size="small"
          onClick={() => setAdding(true)}
          disabled={!subscriptionQuery.isSuccess || !companyName}
        >
          Agregar técnico
        </Button>
      }
    >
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
      ) : technicians.length === 0 ? (
        <Box sx={{ p: 3, textAlign: 'center' }}>
          <Typography sx={{ fontWeight: 600 }} gutterBottom>
            Aún no hay técnicos
          </Typography>
          <Typography color="text.secondary">
            {needsPayment
              ? 'Se dan de alta al registrar el pago de la empresa. Cada uno recibe un correo para crear su contraseña.'
              : 'Agrega a quienes usarán la app. Cada uno recibe un correo para crear su contraseña.'}
          </Typography>
        </Box>
      ) : (
        <TechniciansTable technicians={technicians} />
      )}
      {adding && paidUntil ? (
        <AddTechnicianDialog
          open
          companyId={companyId}
          companyName={companyName}
          paidUntil={paidUntil}
          onClose={() => setAdding(false)}
        />
      ) : null}
      {adding && needsPayment ? (
        <RegisterPaymentDialog
          open
          company={{ id: companyId, name: companyName }}
          startWithTechnician
          intro={
            subscription
              ? 'La suscripción de esta empresa venció. Registra su pago y agrega al técnico en el mismo paso.'
              : 'Esta empresa aún no tiene pagos. Registra su primer pago y agrega a sus técnicos en el mismo paso.'
          }
          onClose={() => setAdding(false)}
        />
      ) : null}
    </Postbox>
  );
}
