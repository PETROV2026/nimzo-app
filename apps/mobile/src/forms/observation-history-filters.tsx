import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FormDialog } from '@/components/form-dialog';
import { FormGroup } from '@/components/form-group';
import { Icon } from '@/components/icon';
import { TextAction } from '@/components/text-action';
import { OptionButtons } from '@/forms/fields/option-buttons';
import {
  activeFilterCount,
  type FilterChoice,
  type HistoryFilterChoices,
  type HistoryFilters,
} from '@/reports/history-view';
import { colors } from '@/theme';

const everything = 'all';

type FilterKey = keyof HistoryFilterChoices;

const filterGroups: { key: FilterKey; title: string; all: string }[] = [
  { key: 'status', title: 'Estado', all: 'Todos' },
  { key: 'classification', title: 'Clasificación', all: 'Todas' },
  { key: 'period', title: 'Periodo', all: 'Todo el historial' },
  { key: 'form', title: 'Formato', all: 'Todos' },
  { key: 'quote', title: '¿Requiere cotización?', all: 'Todas' },
  { key: 'photos', title: 'Fotos', all: 'Todas' },
];

export function hasFilterChoices(choices: HistoryFilterChoices) {
  return Object.values(choices).some((options) => options.length > 0);
}

export function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        count === 0 ? 'Filtros' : `Filtros, ${count} ${count === 1 ? 'activo' : 'activos'}`
      }
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-2 self-start rounded-lg border-2 px-4 ${count > 0 ? 'border-primary-strong bg-primary/10' : 'border-border-strong bg-background'} active:bg-surface`}
    >
      <Icon
        name="options-outline"
        size={22}
        color={count > 0 ? colors['primary-strong'] : colors.foreground}
      />
      <Text
        className={`font-sans-semibold text-base ${count > 0 ? 'text-primary-strong' : 'text-foreground'}`}
      >
        Filtros
      </Text>
      {count > 0 ? (
        <View className="min-w-7 items-center rounded-full bg-primary-strong px-2 py-0.5">
          <Text className="font-sans-bold text-sm text-on-primary">{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function HistoryFiltersDialog({
  choices,
  filters,
  onApply,
  onClose,
}: {
  choices: HistoryFilterChoices;
  filters: HistoryFilters;
  onApply: (filters: HistoryFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<HistoryFilters>(filters);

  function choose(key: FilterKey, value: string | undefined) {
    setDraft((current) => ({
      ...current,
      [key]: value === undefined || value === everything ? undefined : value,
    }));
  }

  return (
    <FormDialog
      title="Filtrar observaciones"
      dirty={false}
      submitLabel="Aplicar"
      submitIcon="checkmark"
      submitVariant="primary"
      onSubmit={() => onApply(draft)}
      onClose={onClose}
    >
      <View className="gap-6">
        {activeFilterCount(draft) > 0 ? (
          <View className="items-end">
            <TextAction
              label="Limpiar filtros"
              icon="close-circle-outline"
              onPress={() => setDraft({})}
            />
          </View>
        ) : null}
        {filterGroups.map(({ key, title, all }) => {
          const options = choices[key] as FilterChoice[];
          if (options.length === 0) return null;
          return (
            <FormGroup key={key} title={title}>
              <OptionButtons
                label={title}
                options={[{ value: everything, label: all }, ...options]}
                value={draft[key] ?? everything}
                onChange={(value) => choose(key, value)}
              />
            </FormGroup>
          );
        })}
      </View>
    </FormDialog>
  );
}
