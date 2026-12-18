import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { subscriptionStatusLabels, type Subscription } from '@nimzo/shared';
import { useList } from '@refinedev/core';

import { DetailItem } from '@/components/detail-item';
import { Postbox } from '@/components/postbox';

const date = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' });

const grantsAccess = new Set<Subscription['status']>(['active', 'trialing', 'past_due']);

export function SubscriptionBox({ technicianId }: { technicianId: string }) {
  const { result, query } = useList<Subscription>({
    resource: 'subscriptions',
    filters: [{ field: 'technician_id', operator: 'eq', value: technicianId }],
    pagination: { pageSize: 1 },
  });
  const subscription = result.data[0];

  return (
    <Postbox title="Suscripción">
      {query.isLoading ? (
        <Skeleton height={80} />
      ) : !subscription ? (
        <Typography color="text.secondary">
          Esta cuenta no tiene suscripción de Stripe. Se administra a mano desde esta página.
        </Typography>
      ) : (
        <>
          <DetailItem label="Estado">
            <Chip
              size="small"
              label={subscriptionStatusLabels[subscription.status]}
              color={grantsAccess.has(subscription.status) ? 'primary' : 'default'}
              variant={grantsAccess.has(subscription.status) ? 'filled' : 'outlined'}
            />
          </DetailItem>
          <DetailItem label={subscription.status === 'canceled' ? 'Terminó' : 'Se renueva'}>
            {subscription.current_period_end
              ? date.format(new Date(subscription.current_period_end))
              : 'Sin fecha'}
          </DetailItem>
          <DetailItem label="Cliente en Stripe">{subscription.stripe_customer_id}</DetailItem>
        </>
      )}
    </Postbox>
  );
}
