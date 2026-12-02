import { memo, type ReactNode, useEffect, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { File } from 'expo-file-system';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { formTitle, observationFields } from '@nimzo/shared';
import { Icon } from '@/components/icon';
import { PhotoViewer } from '@/components/photo-viewer';
import { getDefinition } from '@/forms/definitions';
import { optionToneStyles } from '@/forms/fields/option-buttons';
import {
  historyDate,
  historySummary,
  historyTitles,
  maxHistoryVisits,
  optionLabel,
  recentVisits,
  severityTone,
  withContent,
} from '@/reports/history-view';
import {
  type HistoryObservation,
  type HistoryVisit,
  observationHistory,
} from '@/reports/observation-history';
import { readBranchReports } from '@/reports/reports-db';
import { useServiceForms } from '@/service-forms/service-forms-db';
import { colors } from '@/theme';

type ObservationHistoryPanelProps = {
  technicianId: string;
  branchId: string;
  reportId: string | null;
};

type ViewedPhoto = { uri: string; label: string };

const panelTitle = 'Esta sucursal ya tiene observaciones';
const expandEasing = Easing.out(Easing.cubic);

const statusStyles: Record<string, { box: string; text: string }> = {
  open: { box: 'bg-accent/25', text: 'text-foreground' },
  closed: { box: 'bg-primary/15', text: 'text-primary-strong' },
};

function fileExists(uri: string) {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

function Pill({ label, box, text }: { label: string; box: string; text: string }) {
  return (
    <View className={`rounded-full px-3 py-1 ${box}`}>
      <Text className={`font-sans-bold text-sm ${text}`}>{label}</Text>
    </View>
  );
}

function ClampedText({ text }: { text: string }) {
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <View className="gap-1">
      <View>
        <Text
          numberOfLines={expanded ? undefined : 3}
          className="font-sans text-base leading-6 text-foreground"
        >
          {text}
        </Text>
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onTextLayout={(event) => setLong(event.nativeEvent.lines.length > 3)}
          className="absolute inset-x-0 top-0 font-sans text-base leading-6 opacity-0"
        >
          {text}
        </Text>
      </View>
      {long ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((current) => !current)}
          className="-ml-3 min-h-14 justify-center self-start rounded-lg px-3 active:bg-primary/10"
        >
          <Text className="font-sans-semibold text-base text-primary-strong">
            {expanded ? 'Ver menos' : 'Ver más'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Thumbnails({
  photos,
  onOpen,
}: {
  photos: string[];
  onOpen: (photo: ViewedPhoto) => void;
}) {
  const available = useMemo(() => photos.map(fileExists), [photos]);
  if (photos.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-2.5">
      {photos.map((uri, index) => {
        const label = `Foto ${index + 1} de ${photos.length}`;
        return available[index] ? (
          <Pressable
            key={`${index}:${uri}`}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Ver ${label.toLowerCase()}`}
            onPress={() => onOpen({ uri, label })}
            className="size-[72px] overflow-hidden rounded-xl bg-surface active:opacity-80"
          >
            <Image source={uri} contentFit="cover" style={{ flex: 1 }} />
          </Pressable>
        ) : (
          <View
            key={`${index}:${uri}`}
            accessible
            accessibilityLabel={`${label} no disponible en este dispositivo`}
            className="size-[72px] items-center justify-center rounded-xl border border-border bg-surface"
          >
            <Icon name="image-outline" size={24} color={colors['border-strong']} />
          </View>
        );
      })}
    </View>
  );
}

function ObservationEntry({
  observation,
  onOpen,
}: {
  observation: HistoryObservation;
  onOpen: (photo: ViewedPhoto) => void;
}) {
  const tone = optionToneStyles[severityTone(observation.classification)];
  const classification = optionLabel(
    observationFields,
    'classification',
    observation.classification,
  );
  const statusLabel =
    observation.source === 'report'
      ? optionLabel(observationFields, 'status', observation.status)
      : undefined;
  const status = observation.status ? statusStyles[observation.status] : undefined;
  const location = observation.source === 'report' ? observation.location : undefined;
  const hasMeta = Boolean(classification || (statusLabel && status) || location);

  return (
    <View className="flex-row overflow-hidden rounded-2xl border border-border bg-background">
      <View className={`w-1 ${tone.box}`} />
      <View className="flex-1 gap-2.5 px-4 py-3.5">
        {observation.question ? (
          <View className="flex-row items-start gap-1.5">
            <Icon name="checkbox-outline" size={18} color={colors.foreground} />
            <Text className="flex-1 font-sans-semibold text-sm text-foreground">
              {observation.question}
            </Text>
          </View>
        ) : null}
        {hasMeta ? (
          <View className="flex-row flex-wrap items-center gap-2">
            {classification ? (
              <Pill label={classification} box={tone.box} text={tone.text} />
            ) : null}
            {statusLabel && status ? (
              <Pill label={statusLabel} box={status.box} text={status.text} />
            ) : null}
            {location ? (
              <Text className="font-sans-medium text-sm text-muted">{location}</Text>
            ) : null}
          </View>
        ) : null}
        {observation.observation ? <ClampedText text={observation.observation} /> : null}
        <Thumbnails photos={observation.photos} onOpen={onOpen} />
      </View>
    </View>
  );
}

function Visit({
  visit,
  last,
  onOpen,
}: {
  visit: HistoryVisit;
  last: boolean;
  onOpen: (photo: ViewedPhoto) => void;
}) {
  return (
    <View className="flex-row gap-3.5">
      <View className="w-6 items-center">
        <View className="mt-1 size-3.5 rounded-full border-[3px] border-primary bg-background" />
        {last ? null : <View className="mt-1 w-0.5 flex-1 bg-border" />}
      </View>
      <View className={`flex-1 gap-2.5 ${last ? '' : 'pb-6'}`}>
        <View className="flex-row flex-wrap items-baseline gap-x-3 gap-y-1">
          <Text className="font-sans-bold text-base text-foreground">
            {historyDate(visit.date)}
          </Text>
          <Text className="font-sans text-base text-muted">{visit.formTitle}</Text>
        </View>
        {visit.observations.map((observation, index) => (
          <ObservationEntry key={index} observation={observation} onOpen={onOpen} />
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
  const [viewing, setViewing] = useState<ViewedPhoto | null>(null);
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
          <View className="border-t border-accent bg-background px-5 pb-6 pt-5">
            {shown.map((visit, index) => (
              <Visit
                key={visit.reportId}
                visit={visit}
                last={index === shown.length - 1}
                onOpen={setViewing}
              />
            ))}
            {truncated ? (
              <Text className="mt-4 font-sans text-sm text-muted">
                {`Mostrando las ${maxHistoryVisits} visitas más recientes`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Expandable>
      {viewing ? (
        <PhotoViewer uri={viewing.uri} label={viewing.label} onClose={() => setViewing(null)} />
      ) : null}
    </View>
  );
});
