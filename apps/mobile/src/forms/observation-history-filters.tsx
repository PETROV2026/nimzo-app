import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { observationFields } from '@nimzo/shared';
import { FormDialog } from '@/components/form-dialog';
import { Icon } from '@/components/icon';
import { TextAction } from '@/components/text-action';
import { severityMarks } from '@/forms/observation-preview-dialog';
import {
  activeFilterCount,
  type FilterChoice,
  filterKeys,
  filterTags,
  filterVisits,
  type HistoryFilterChoices,
  type HistoryFilters,
  historyCount,
  historyFilterChoices,
  severityTone,
} from '@/reports/history-view';
import type { HistoryVisit } from '@/reports/observation-history';
import { colors } from '@/theme';

type FilterKey = keyof HistoryFilterChoices;

const groupTitles: Record<FilterKey, string> = {
  status: 'Estado',
  classification: 'Clasificación',
  date: 'Fecha',
  quote: '¿Requiere cotización?',
  photos: 'Fotos',
};

function observationsLabel(count: number) {
  return `${count} ${count === 1 ? 'observación' : 'observaciones'}`;
}

export function useHistoryFilters(visits: HistoryVisit[]) {
  const [filters, setFilters] = useState<HistoryFilters>({});
  const [editing, setEditing] = useState(false);
  const choices = useMemo(() => historyFilterChoices(observationFields, visits), [visits]);
  const filtered = useMemo(() => filterVisits(visits, filters), [visits, filters]);
  return useMemo(
    () => ({
      visits,
      filters,
      setFilters,
      editing,
      setEditing,
      choices,
      filtered,
      available: Object.values(choices).some((options) => options.length > 0),
      active: activeFilterCount(filters),
    }),
    [visits, filters, editing, choices, filtered],
  );
}

export type HistoryFiltering = ReturnType<typeof useHistoryFilters>;

export function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  const active = count > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        active ? `Filtros, ${count} ${count === 1 ? 'activo' : 'activos'}` : 'Filtros'
      }
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-2 rounded-full border px-5 ${active ? 'border-primary-strong bg-primary-strong active:opacity-90' : 'border-border-strong bg-background active:bg-surface'}`}
    >
      <Icon
        name="options-outline"
        size={22}
        color={active ? colors['on-primary'] : colors.foreground}
      />
      <Text
        className={`font-sans-semibold text-base ${active ? 'text-on-primary' : 'text-foreground'}`}
      >
        Filtros
      </Text>
      {active ? (
        <View className="min-w-6 items-center rounded-full bg-background px-1.5">
          <Text className="font-sans-bold text-sm text-primary-strong">{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function ActiveFilters({ filtering }: { filtering: HistoryFiltering }) {
  const { filters, setFilters, choices, filtered, visits } = filtering;
  const tags = filterTags(filters, choices);
  if (tags.length === 0) return null;
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <Text className="mr-2 font-sans-medium text-base text-muted">
        {`${historyCount(filtered)} de ${observationsLabel(historyCount(visits))}`}
      </Text>
      {tags.map((tag) => (
        <Pressable
          key={tag.key}
          accessibilityRole="button"
          accessibilityLabel={`Quitar el filtro ${tag.label}`}
          onPress={() => setFilters({ ...filters, [tag.key]: undefined })}
          className="min-h-14 flex-row items-center gap-2 rounded-full bg-primary/10 pl-5 pr-4 active:bg-primary/20"
        >
          <Text className="font-sans-medium text-base text-primary-strong">{tag.label}</Text>
          <Icon name="close" size={18} color={colors['primary-strong']} />
        </Pressable>
      ))}
      <TextAction label="Limpiar todo" onPress={() => setFilters({})} />
    </View>
  );
}

export function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    <View className="items-center gap-2 rounded-2xl border border-dashed border-border-strong px-6 py-8">
      <Icon name="search-outline" size={32} color={colors.muted} />
      <Text className="text-center font-sans-semibold text-base text-foreground">
        Ninguna observación coincide con los filtros
      </Text>
      <TextAction label="Limpiar filtros" onPress={onClear} />
    </View>
  );
}

function FilterChip({
  label,
  selected,
  mark,
  onPress,
}: {
  label: string;
  selected: boolean;
  mark?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-2 rounded-full border px-5 ${selected ? 'border-primary-strong bg-primary-strong' : 'border-border-strong bg-background active:bg-surface'}`}
    >
      {selected ? (
        <Icon name="checkmark" size={20} color={colors['on-primary']} />
      ) : mark ? (
        <View className={`size-2.5 rounded-sm ${mark}`} />
      ) : null}
      <Text
        className={`font-sans-medium text-base ${selected ? 'text-on-primary' : 'text-foreground'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function HistoryFiltersDialog({ filtering }: { filtering: HistoryFiltering }) {
  const { choices, filters, setFilters, setEditing } = filtering;
  const [draft, setDraft] = useState<HistoryFilters>(filters);
  const groups = filterKeys.filter((key) => choices[key].length > 0);

  function toggle(key: FilterKey, value: string) {
    setDraft((current) => ({
      ...current,
      [key]: current[key] === value ? undefined : value,
    }));
  }

  return (
    <FormDialog
      title="Filtrar observaciones"
      dirty={false}
      wide
      cancelable={false}
      closeOnBackdrop
      submitLabel="Aplicar"
      submitVariant="primary"
      footerStart={
        activeFilterCount(draft) > 0 ? (
          <TextAction label="Limpiar filtros" onPress={() => setDraft({})} />
        ) : undefined
      }
      onSubmit={() => {
        setFilters(draft);
        setEditing(false);
      }}
      onClose={() => setEditing(false)}
    >
      <View>
        {groups.map((key, index) => (
          <View
            key={key}
            accessibilityRole="radiogroup"
            accessibilityLabel={groupTitles[key]}
            className={`gap-3 py-5 ${index === 0 ? 'pt-0' : 'border-t border-border'} ${index === groups.length - 1 ? 'pb-0' : ''}`}
          >
            <Text className="font-sans-semibold text-base text-foreground">{groupTitles[key]}</Text>
            <View className="flex-row flex-wrap gap-2">
              {(choices[key] as FilterChoice[]).map((choice) => (
                <FilterChip
                  key={choice.value}
                  label={choice.label}
                  selected={draft[key] === choice.value}
                  mark={
                    key === 'classification'
                      ? severityMarks[severityTone(choice.value)].mark
                      : undefined
                  }
                  onPress={() => toggle(key, choice.value)}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
    </FormDialog>
  );
}
