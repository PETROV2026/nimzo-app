import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formDefinitionFor, formTitle, observationFields } from '@nimzo/shared';
import { Icon } from '@/components/icon';
import {
  FilterButton,
  HistoryFiltersDialog,
  hasFilterChoices,
} from '@/forms/observation-history-filters';
import { ObservationPreviewDialog, severityMarks } from '@/forms/observation-preview-dialog';
import { TextAction } from '@/components/text-action';
import {
  activeFilterCount,
  filterVisits,
  type HistoryEntry,
  type HistoryFilters,
  type HistoryGroup,
  historyCount,
  historyDate,
  historyFilterChoices,
  historyGroups,
  historyStamp,
  historySummary,
  historyTitles,
  maxHistoryVisits,
  optionLabel,
  recentVisits,
  severityTone,
  withContent,
} from '@/reports/history-view';
import { type HistoryVisit, observationHistory } from '@/reports/observation-history';
import { readBranchReports } from '@/reports/reports-db';
import { useServiceForms } from '@/service-forms/service-forms-db';
import { colors } from '@/theme';

export function useObservationHistory(
  technicianId: string,
  branchId: string | undefined,
  reportId: string | null,
) {
  const forms = useServiceForms();
  return useMemo(() => {
    const visits =
      technicianId && branchId
        ? withContent(
            observationHistory(
              readBranchReports(technicianId, branchId),
              reportId,
              formDefinitionFor,
              historyTitles(forms, formTitle),
            ),
          )
        : [];
    const summary = historySummary(visits);
    const open =
      summary.open === 0
        ? ''
        : summary.open === 1
          ? ' 1 sigue abierta.'
          : ` ${summary.open} siguen abiertas.`;
    return { visits, note: `${summary.text} en esta sucursal.${open}` };
  }, [technicianId, branchId, reportId, forms]);
}

function HistoryRow({
  entry,
  last,
  onOpen,
}: {
  entry: HistoryEntry;
  last: boolean;
  onOpen: (entry: HistoryEntry) => void;
}) {
  const { observation } = entry;
  const stamp = historyStamp(entry.date);
  const classification = optionLabel(
    observationFields,
    'classification',
    observation.classification,
  );
  const mark = severityMarks[severityTone(observation.classification)];
  const where = observation.question ?? observation.location ?? observation.system;
  const title = observation.observation ?? 'Sin descripción';
  const photos = observation.photos.length;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, classification, historyDate(entry.date)]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint="Abre la observación completa"
      onPress={() => onOpen(entry)}
      className={`min-h-[76px] flex-row items-center gap-4 px-4 py-3 active:bg-surface ${last ? '' : 'border-b border-border'}`}
    >
      <View className="w-14 items-center">
        <Text className="font-sans-bold text-2xl text-foreground">{stamp.day}</Text>
        <Text className="font-sans-medium text-xs text-muted">{stamp.month}</Text>
      </View>
      <View className="h-10 w-px bg-border" />
      <View className="min-w-0 flex-1 gap-1">
        <Text numberOfLines={1} className="font-sans-semibold text-base text-foreground">
          {title}
        </Text>
        <View className="flex-row gap-3">
          {where ? (
            <Text numberOfLines={1} className="shrink font-sans-medium text-sm text-muted">
              {where}
            </Text>
          ) : null}
          <Text numberOfLines={1} className="shrink font-sans text-sm text-muted">
            {entry.formTitle}
          </Text>
        </View>
      </View>
      <View className="items-end gap-1">
        {classification ? (
          <View className="flex-row items-center gap-2">
            <View className={`size-2.5 rounded-sm ${mark.mark}`} />
            <Text className={`font-sans-semibold text-sm ${mark.text}`}>{classification}</Text>
          </View>
        ) : null}
        {photos > 0 ? (
          <View className="flex-row items-center gap-1">
            <Icon name="camera-outline" size={16} color={colors.muted} />
            <Text className="font-sans text-sm text-muted">{photos}</Text>
          </View>
        ) : null}
      </View>
      <Icon name="chevron-forward" size={22} color={colors['border-strong']} />
    </Pressable>
  );
}

function HistoryGroupList({
  group,
  onOpen,
}: {
  group: HistoryGroup;
  onOpen: (entry: HistoryEntry) => void;
}) {
  return (
    <View className="gap-3">
      <View className="flex-row items-baseline gap-2">
        <Text accessibilityRole="header" className="font-sans-semibold text-lg text-foreground">
          {group.title}
        </Text>
        <Text className="font-sans-medium text-base text-muted">{group.entries.length}</Text>
      </View>
      <View className="overflow-hidden rounded-2xl border border-border bg-background">
        {group.entries.map((entry, index) => (
          <HistoryRow
            key={`${entry.reportId}:${index}`}
            entry={entry}
            last={index === group.entries.length - 1}
            onOpen={onOpen}
          />
        ))}
      </View>
    </View>
  );
}

function filteredNote(shown: number, total: number) {
  return `${shown} de ${total} ${total === 1 ? 'observación' : 'observaciones'}`;
}

export function ObservationHistoryList({ visits }: { visits: HistoryVisit[] }) {
  const [preview, setPreview] = useState<HistoryEntry | null>(null);
  const [filters, setFilters] = useState<HistoryFilters>({});
  const [filtering, setFiltering] = useState(false);
  const choices = useMemo(() => historyFilterChoices(observationFields, visits), [visits]);
  const filtered = useMemo(() => filterVisits(visits, filters), [visits, filters]);
  const { shown, truncated } = recentVisits(filtered);
  const groups = useMemo(() => historyGroups(shown), [shown]);
  const active = activeFilterCount(filters);

  return (
    <View className="gap-6">
      {hasFilterChoices(choices) ? (
        <View className="flex-row flex-wrap items-center gap-x-4 gap-y-2">
          <FilterButton count={active} onPress={() => setFiltering(true)} />
          {active > 0 ? (
            <>
              <Text className="font-sans text-base text-muted">
                {filteredNote(historyCount(filtered), historyCount(visits))}
              </Text>
              <TextAction
                label="Limpiar filtros"
                icon="close-circle-outline"
                onPress={() => setFilters({})}
              />
            </>
          ) : null}
        </View>
      ) : null}
      {active > 0 && groups.length === 0 ? (
        <Text className="font-sans text-base text-muted">
          Ninguna observación coincide con los filtros.
        </Text>
      ) : null}
      {groups.map((group) => (
        <HistoryGroupList key={group.status} group={group} onOpen={setPreview} />
      ))}
      {truncated ? (
        <Text className="font-sans text-sm text-muted">
          {`Mostrando las ${maxHistoryVisits} visitas más recientes`}
        </Text>
      ) : null}
      {preview ? (
        <ObservationPreviewDialog entry={preview} onClose={() => setPreview(null)} />
      ) : null}
      {filtering ? (
        <HistoryFiltersDialog
          choices={choices}
          filters={filters}
          onApply={(next) => {
            setFilters(next);
            setFiltering(false);
          }}
          onClose={() => setFiltering(false)}
        />
      ) : null}
    </View>
  );
}
