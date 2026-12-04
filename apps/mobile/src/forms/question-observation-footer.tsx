import { useCallback, useRef, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, Keyframe, ReduceMotion } from 'react-native-reanimated';
import { useFormContext } from 'react-hook-form';
import { observationFields, questionObservationsKey } from '@nimzo/shared';
import { Icon } from '@/components/icon';
import { TextAction } from '@/components/text-action';
import { useQuestionObservations } from '@/forms/form-context';
import type { FormValues } from '@/forms/form-values';
import {
  entriesOf,
  type ObservationsSummary,
  type Severity,
  summarizeObservations,
} from '@/forms/question-observations';
import { colors } from '@/theme';

const chipEntering = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.95 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.out(Easing.cubic) },
})
  .duration(200)
  .reduceMotion(ReduceMotion.System);

const chipStyles: Record<Severity, { box: string; text: string; dot: string; tint: string }> = {
  noncritical_deficiency: {
    box: 'border-border-strong bg-surface',
    text: 'text-foreground',
    dot: 'bg-muted',
    tint: colors.foreground,
  },
  critical_deficiency: {
    box: 'border-danger/40 bg-danger/10',
    text: 'text-danger-strong',
    dot: 'bg-danger-strong',
    tint: colors['danger-strong'],
  },
  impairment: {
    box: 'border-destructive/40 bg-destructive/10',
    text: 'text-destructive',
    dot: 'bg-destructive',
    tint: colors.destructive,
  },
};

const noSummary: ObservationsSummary = { count: 0, incomplete: false };

function sameSummary(a: ObservationsSummary, b: ObservationsSummary) {
  return a.count === b.count && a.severity === b.severity && a.incomplete === b.incomplete;
}

function useObservationsSummary(key: string) {
  const { subscribe, getValues } = useFormContext<FormValues>();
  const last = useRef(noSummary);
  const listen = useCallback(
    (notify: () => void) =>
      subscribe({ name: questionObservationsKey, formState: { values: true }, callback: notify }),
    [subscribe],
  );
  const read = useCallback(() => {
    const next = summarizeObservations(entriesOf(getValues(), key).map(({ entry }) => entry));
    if (!sameSummary(last.current, next)) last.current = next;
    return last.current;
  }, [getValues, key]);
  return useSyncExternalStore(listen, read);
}

const classificationField = observationFields.find((field) => field.id === 'classification');

function classificationLabel(severity: Severity | undefined) {
  if (!classificationField || !('options' in classificationField)) return 'Observación';
  return (
    classificationField.options.find((item) => item.value === severity)?.label ?? 'Observación'
  );
}

function chipLabel(summary: ObservationsSummary) {
  return summary.count === 1
    ? classificationLabel(summary.severity)
    : `${summary.count} observaciones`;
}

type FooterProps = { name: string; questionKey: string; indent: boolean };

export function QuestionObservationFooter({ name, questionKey, indent }: FooterProps) {
  const { enabled, open } = useQuestionObservations();
  const summary = useObservationsSummary(questionKey);
  const padding = indent ? 'pl-[68px]' : 'pl-6';

  if (summary.count === 0) {
    if (!enabled) return null;
    return (
      <View className={`-mt-2 pb-3 pr-4 ${padding}`}>
        <View className="-ml-3">
          <TextAction
            icon="add-circle-outline"
            label="Agregar observación"
            onPress={() => open(name, true)}
          />
        </View>
      </View>
    );
  }

  const style = summary.incomplete
    ? undefined
    : chipStyles[summary.severity ?? 'noncritical_deficiency'];
  const label = summary.incomplete ? 'Falta completar' : chipLabel(summary);

  return (
    <View className={`-mt-2 pb-3 pr-4 ${padding}`}>
      <Animated.View
        key={summary.incomplete ? 'missing' : 'chip'}
        entering={chipEntering}
        className="self-start"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            summary.incomplete ? 'Observación: falta completar' : `Observación: ${label}`
          }
          accessibilityHint="Abre la observación de esta pregunta"
          onPress={() => open(name)}
          className={`min-h-14 flex-row items-center gap-2.5 rounded-full border-[1.5px] pl-3.5 pr-4 active:opacity-70 ${style ? style.box : 'border-danger-strong bg-background'}`}
        >
          {style ? (
            <View className={`size-2.5 rounded-full ${style.dot}`} />
          ) : (
            <Icon name="alert-circle-outline" size={20} color={colors['danger-strong']} />
          )}
          <Text
            className={`font-sans-semibold text-base ${style ? style.text : 'text-danger-strong'}`}
          >
            {label}
          </Text>
          <Icon
            name="chevron-forward"
            size={18}
            color={style ? style.tint : colors['danger-strong']}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
}
