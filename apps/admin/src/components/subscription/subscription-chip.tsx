import Chip from '@mui/material/Chip';
import { mexicoToday, subscriptionStage, subscriptionStageLabels } from '@nimzo/shared';

const stageColor = {
  current: 'primary',
  due_30: 'warning',
  due_7: 'warning',
  expired: 'error',
  deactivated: 'default',
} as const;

export function SubscriptionChip({ paidUntil }: { paidUntil: string | null | undefined }) {
  if (!paidUntil) return <Chip size="small" label="Sin pagos" variant="outlined" />;
  const stage = subscriptionStage(paidUntil, mexicoToday());
  return (
    <Chip
      size="small"
      label={subscriptionStageLabels[stage]}
      color={stageColor[stage]}
      variant={stage === 'deactivated' ? 'outlined' : 'filled'}
    />
  );
}
