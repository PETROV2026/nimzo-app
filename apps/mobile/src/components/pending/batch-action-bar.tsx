import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import type { BatchPlan } from '@/reports/batch-actions';

type BatchActionBarProps = {
  plan: BatchPlan;
  onSign: () => void;
  onSend: () => void;
};

export function BatchActionBar({ plan, onSign, onSend }: BatchActionBarProps) {
  const signCount = plan.signable.length;
  const sendCount = plan.sendable.length;

  return (
    <View className="flex-row flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border bg-background px-6 py-4">
      <View className="min-w-64 flex-1 gap-1" accessibilityLiveRegion="polite">
        <Text className="font-sans-semibold text-base text-foreground">{plan.summary}</Text>
        {plan.note ? <Text className="font-sans text-sm text-muted">{plan.note}</Text> : null}
      </View>
      <View className="flex-row gap-3">
        <Button
          variant="outline"
          icon="create-outline"
          label={`Firmar y terminar (${signCount})`}
          disabled={signCount === 0 || plan.signProblem !== null}
          onPress={onSign}
        />
        <Button
          icon="paper-plane-outline"
          label={`Enviar (${sendCount})`}
          disabled={sendCount === 0 || plan.sendProblem !== null}
          onPress={onSend}
        />
      </View>
    </View>
  );
}
