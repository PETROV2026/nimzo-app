import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { selectedLabel } from '@/reports/batch-actions';
import { colors } from '@/theme';

type SelectionToolbarProps = {
  selecting: boolean;
  total: number;
  selected: number;
  allSelected: boolean;
  onStart: () => void;
  onExit: () => void;
  onToggleAll: () => void;
};

function countLabel(total: number) {
  return total === 1
    ? '1 reporte con todas sus respuestas'
    : `${total} reportes con todas sus respuestas`;
}

export function SelectionToolbar({
  selecting,
  total,
  selected,
  allSelected,
  onStart,
  onExit,
  onToggleAll,
}: SelectionToolbarProps) {
  if (total === 0) return null;

  if (!selecting) {
    return (
      <View className="flex-row items-center justify-between gap-4 px-6 pb-3">
        <Text className="shrink font-sans text-base text-muted">{countLabel(total)}</Text>
        <Button variant="outline" icon="checkbox-outline" label="Seleccionar" onPress={onStart} />
      </View>
    );
  }

  return (
    <View className="flex-row items-center justify-between gap-4 px-6 pb-3">
      <View className="shrink flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salir de la selección"
          onPress={onExit}
          className="size-14 items-center justify-center rounded-lg border border-border bg-background active:bg-surface"
        >
          <Icon name="close" size={26} color={colors.foreground} />
        </Pressable>
        <Text
          accessibilityLiveRegion="polite"
          className={`shrink ${selected === 0 ? 'font-sans text-base text-muted' : 'font-sans-bold text-xl text-foreground'}`}
        >
          {selectedLabel(selected)}
        </Text>
      </View>
      <Button
        variant="ghost"
        label={allSelected ? 'Quitar la selección' : 'Seleccionar todos'}
        onPress={onToggleAll}
      />
    </View>
  );
}
