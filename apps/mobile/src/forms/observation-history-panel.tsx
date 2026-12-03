import { memo, type ReactNode, useEffect, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { formTitle, observationFields } from '@nimzo/shared';
import { Icon } from '@/components/icon';
import { getDefinition } from '@/forms/definitions';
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

type ObservationHistoryPanelProps = {
  technicianId: string;
  branchId: string;
  reportId: string | null;
};

const panelTitle = 'Esta sucursal ya tiene observaciones';
const expandEasing = Easing.out(Easing.cubic);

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

function Expandable({ open, children }: { open: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const height = useSharedValue(0);
  const progress = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    const target = open ? 1 : 0;
    progress.set(reduced ? target : withTiming(target, { duration: 250, easing: expandEasing }));
  }, [open, progress, reduced]);

  const style = useAnimatedStyle(() => ({
    height: height.get() * progress.get(),
    opacity: progress.get(),
  }));

  return (
    <Animated.View
      style={[{ overflow: 'hidden' }, style]}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      pointerEvents={open ? 'auto' : 'none'}
    >
      <View
        className="absolute inset-x-0 top-0"
        onLayout={(event: LayoutChangeEvent) => height.set(event.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </Animated.View>
  );
}

function Chevron({ open }: { open: boolean }) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    const target = open ? 1 : 0;
    turn.set(reduced ? target : withTiming(target, { duration: 250, easing: expandEasing }));
  }, [open, reduced, turn]);

  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.get() * 180}deg` }],
  }));

  return (
    <Animated.View className="size-11 items-center justify-center" style={style}>
      <Icon name="chevron-down" size={24} color={colors.muted} />
    </Animated.View>
  );
}

function HistoryIcon() {
  return (
    <View className="size-11 items-center justify-center rounded-full bg-surface">
      <Icon name="time-outline" size={22} color={colors.muted} />
    </View>
  );
}

export const ObservationHistoryPanel = memo(function ObservationHistoryPanel({
  technicianId,
  branchId,
  reportId,
}: ObservationHistoryPanelProps) {
  const forms = useServiceForms();
  const visits = useMemo(
    () =>
      withContent(
        observationHistory(
          readBranchReports(technicianId, branchId),
          reportId,
          getDefinition,
          historyTitles(forms, formTitle),
        ),
      ),
    [technicianId, branchId, reportId, forms],
  );
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [preview, setPreview] = useState<HistoryEntry | null>(null);
  const summary = historySummary(visits);
  const { shown, truncated } = recentVisits(visits);

  if (visits.length === 0) {
    return (
      <View className="min-h-16 flex-row items-center gap-3.5 rounded-2xl border border-border bg-background px-5 py-3">
        <HistoryIcon />
        <Text className="flex-1 font-sans text-base text-muted">
          Aún no hay observaciones anteriores en esta sucursal en este dispositivo.
        </Text>
      </View>
    );
  }

  const openLabel = summary.open === 1 ? '1 sigue abierta' : `${summary.open} siguen abiertas`;

  return (
    <View className="overflow-hidden rounded-2xl border-2 border-accent bg-accent/10">
      <View className="flex-row flex-wrap items-center gap-4 px-5 py-4">
        <View className="size-12 items-center justify-center rounded-full bg-accent">
          <Icon name="time" size={24} color={colors['on-accent']} />
        </View>
        <View className="min-w-[200px] flex-1 gap-1.5">
          <Text accessibilityRole="header" className="font-sans-bold text-lg text-foreground">
            {panelTitle}
          </Text>
          <Text className="font-sans text-base text-foreground">{summary.text}</Text>
          {summary.open > 0 ? (
            <View className="flex-row items-center gap-2 self-start rounded-full bg-background px-3 py-1">
              <View className="size-2 rounded-full bg-danger-strong" />
              <Text className="font-sans-semibold text-sm text-danger-strong">{openLabel}</Text>
            </View>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Ocultar historial' : `Ver historial, ${summary.text}`}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            setMounted(true);
            setOpen((current) => !current);
          }}
          className="min-h-14 flex-row items-center gap-2 rounded-xl border-2 border-foreground bg-background px-4 active:bg-surface"
        >
          <Text className="font-sans-semibold text-base text-foreground">
            {open ? 'Ocultar historial' : 'Ver historial'}
          </Text>
          <Chevron open={open} />
        </Pressable>
      </View>
      <Expandable open={open}>
        {mounted ? (
          <View className="gap-6 border-t border-accent bg-background px-5 pb-6 pt-5">
            {historyGroups(shown).map((group) => (
              <HistoryGroupList key={group.status} group={group} onOpen={setPreview} />
            ))}
            {truncated ? (
              <Text className="font-sans text-sm text-muted">
                {`Mostrando las ${maxHistoryVisits} visitas más recientes`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Expandable>
      {preview ? (
        <ObservationPreviewDialog entry={preview} onClose={() => setPreview(null)} />
      ) : null}
    </View>
  );
});
