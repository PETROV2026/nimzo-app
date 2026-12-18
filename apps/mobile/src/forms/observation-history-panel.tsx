import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formDefinitionFor, formTitle, observationFields } from '@nimzo/shared';
import { Icon } from '@/components/icon';
import {
  ActiveFilters,
  type HistoryFiltering,
  HistoryFiltersDialog,
  NoMatches,
} from '@/forms/observation-history-filters';
import { ObservationPreviewDialog, severityMarks } from '@/forms/observation-preview-dialog';
import {
  type HistoryEntry,
  type HistoryGroup,
  historyDate,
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
import { observationHistory } from '@/reports/observation-history';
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
      accessibilityLabel={[title, classification, where, historyDate(entry.date)]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint="Abre la observación completa"
      onPress={() => onOpen(entry)}
      className={`min-h-28 flex-row items-stretch active:bg-surface ${last ? '' : 'border-b border-border'}`}
    >
      <View className={`w-1.5 ${classification ? mark.mark : 'bg-border'}`} />
      <View className="w-24 items-center justify-center gap-0.5 py-4">
        <Text className="font-sans-bold text-3xl text-foreground">{stamp.day}</Text>
        <Text className="font-sans-medium text-base text-foreground">{stamp.month}</Text>
      </View>
      <View className="my-4 w-px bg-border" />
      <View className="min-w-0 flex-1 justify-center gap-2 py-4 pl-5 pr-3">
        <Text numberOfLines={2} className="font-sans-semibold text-xl leading-7 text-foreground">
          {title}
        </Text>
        {where ? (
          <View className="flex-row items-start gap-2">
            <Icon name="location-outline" size={20} color={colors.muted} />
            <Text numberOfLines={2} className="shrink font-sans text-lg leading-6 text-foreground">
              {where}
            </Text>
          </View>
        ) : null}
        <Text numberOfLines={1} className="font-sans text-base text-muted">
          {entry.formTitle}
        </Text>
      </View>
      <View className="items-end justify-center gap-3 py-4 pl-2 pr-3">
        {classification ? (
          <View className="flex-row items-center gap-2 rounded-full border border-border-strong px-3 py-1.5">
            <View className={`size-3 rounded-full ${mark.mark}`} />
            <Text className={`font-sans-semibold text-base ${mark.text}`}>{classification}</Text>
          </View>
        ) : null}
        {photos > 0 ? (
          <View className="flex-row items-center gap-2">
            <Icon name="camera-outline" size={22} color={colors.muted} />
            <Text className="font-sans-medium text-base text-muted">
              {photos === 1 ? '1 foto' : `${photos} fotos`}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="justify-center pr-4">
        <Icon name="chevron-forward" size={28} color={colors.muted} />
      </View>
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
  const count = group.entries.length;
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        <Text accessibilityRole="header" className="font-sans-bold text-xl text-foreground">
          {group.title}
        </Text>
        <View className="min-w-9 items-center rounded-full bg-surface px-3 py-1">
          <Text
            accessibilityLabel={count === 1 ? '1 observación' : `${count} observaciones`}
            className="font-sans-semibold text-base text-foreground"
          >
            {count}
          </Text>
        </View>
      </View>
      <View className="overflow-hidden rounded-2xl border border-border-strong bg-background">
        {group.entries.map((entry, index) => (
          <HistoryRow
            key={`${entry.reportId}:${index}`}
            entry={entry}
            last={index === count - 1}
            onOpen={onOpen}
          />
        ))}
      </View>
    </View>
  );
}

export function ObservationHistoryList({ filtering }: { filtering: HistoryFiltering }) {
  const [preview, setPreview] = useState<HistoryEntry | null>(null);
  const { shown, truncated } = recentVisits(filtering.filtered);
  const groups = useMemo(() => historyGroups(shown), [shown]);

  return (
    <View className="gap-6">
      <ActiveFilters filtering={filtering} />
      {filtering.active > 0 && groups.length === 0 ? (
        <NoMatches onClear={() => filtering.setFilters({})} />
      ) : null}
      {groups.map((group) => (
        <HistoryGroupList key={group.status} group={group} onOpen={setPreview} />
      ))}
      {truncated ? (
        <Text className="font-sans text-base text-muted">
          {`Mostrando las ${maxHistoryVisits} visitas más recientes`}
        </Text>
      ) : null}
      {preview ? (
        <ObservationPreviewDialog entry={preview} onClose={() => setPreview(null)} />
      ) : null}
      {filtering.editing ? <HistoryFiltersDialog filtering={filtering} /> : null}
    </View>
  );
}
