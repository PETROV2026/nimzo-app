import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useMemo,
  useState,
} from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import type { FormDefinition, FormObservations } from '@nimzo/shared';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormDialog } from '@/components/form-dialog';
import { Icon } from '@/components/icon';
import { TextAction } from '@/components/text-action';
import {
  type QuestionObservations,
  QuestionObservationsContext,
  useFormReadOnly,
} from '@/forms/form-context';
import type { FormValues } from '@/forms/form-values';
import {
  blankObservation,
  entriesOf,
  fails,
  isBlank,
  isIncomplete,
  questionField,
  questionKey,
} from '@/forms/question-observations';
import { ObservationBody, ObservationCard } from '@/forms/render-node';
import { colors } from '@/theme';

type EntryValues = Record<string, Record<string, unknown>[]>;

function rowsOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function FailingBadge({ label }: { label: string }) {
  return (
    <View className="h-8 min-w-8 items-center justify-center rounded-lg bg-danger-strong px-2.5">
      <Text className="font-sans-bold text-base text-on-danger">{label}</Text>
    </View>
  );
}

type DialogProps = {
  definition: FormDefinition;
  node: FormObservations;
  name: string;
  onClose: () => void;
};

function QuestionObservationsDialog({ definition, node, name, onClose }: DialogProps) {
  const { getValues } = useFormContext<FormValues>();
  const readOnly = useFormReadOnly();
  const [question] = useState(() => {
    const values = getValues();
    return {
      key: questionKey(name, values, definition) ?? '',
      field: questionField(name, values, definition),
    };
  });
  const answer = useWatch<FormValues>({ name });
  const [confirming, setConfirming] = useState(false);
  const { fields, append, remove } = useFieldArray<EntryValues>({ name: node.id });
  const [collapsed, setCollapsed] = useState(() => {
    const entries = entriesOf(getValues(), question.key);
    if (entries.length <= 1) return new Set<string>();
    const done = new Set(
      entries
        .filter(({ entry }) => !isBlank(entry) && !isIncomplete(entry))
        .map(({ index }) => index),
    );
    return new Set(fields.filter((_, index) => done.has(index)).map((entry) => entry.id));
  });
  const entries = fields.flatMap((entry, index) =>
    entry.question === question.key ? [{ id: entry.id, index }] : [],
  );

  function toggle(id: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function close() {
    if (!readOnly) {
      const blanks = entriesOf(getValues(), question.key)
        .filter(({ entry }) => isBlank(entry))
        .map(({ index }) => index)
        .sort((a, b) => b - a);
      for (const index of blanks) remove(index);
    }
    onClose();
  }

  const field = question.field;
  const badge =
    field && fails(field, answer) ? (
      <FailingBadge label={field.type === 'check' ? 'X' : 'NO'} />
    ) : undefined;

  const single = entries.length === 1 ? entries[0] : undefined;

  function removeSingle() {
    setConfirming(false);
    if (single) remove(single.index);
    onClose();
  }

  function askRemove() {
    if (!single) return;
    const entry = entriesOf(getValues(), question.key).find(({ index }) => index === single.index);
    if (!entry || isBlank(entry.entry)) removeSingle();
    else setConfirming(true);
  }

  const footerStart = readOnly ? undefined : single ? (
    <Pressable
      onPress={askRemove}
      accessibilityRole="button"
      className="min-h-14 flex-row items-center gap-2 self-start rounded-lg px-3 active:bg-destructive/10"
    >
      <Icon name="trash-outline" size={22} color={colors.destructive} />
      <Text className="font-sans-semibold text-lg text-destructive">Quitar observación</Text>
    </Pressable>
  ) : entries.length === 0 ? (
    <TextAction
      icon="add-circle-outline"
      label="Agregar observación"
      onPress={() => append(blankObservation(node.children, { question: question.key }))}
    />
  ) : undefined;

  return (
    <>
      <FormDialog
        title="Observación"
        titleBadge={badge}
        dirty={false}
        cancelable={false}
        submitLabel="Listo"
        submitVariant="primary"
        closeOnBackdrop
        footerStart={footerStart}
        onSubmit={close}
        onClose={close}
      >
        {entries.length === 0 ? (
          <Text className="rounded-lg border border-dashed border-border-strong px-4 py-4 font-sans text-base text-muted">
            {readOnly ? 'Sin observación.' : 'Esta pregunta aún no tiene observación.'}
          </Text>
        ) : single ? (
          <ObservationBody fields={node.children} name={`${node.id}.${single.index}.`} />
        ) : (
          <View className="gap-4">
            {entries.map((entry, position) => (
              <ObservationCard
                key={entry.id}
                fields={node.children}
                name={`${node.id}.${entry.index}`}
                number={position + 1}
                open={!collapsed.has(entry.id)}
                onToggle={() => toggle(entry.id)}
                onRemove={readOnly ? undefined : () => remove(entry.index)}
              />
            ))}
          </View>
        )}
      </FormDialog>
      {confirming ? (
        <ConfirmDialog
          title="¿Quitar esta observación?"
          message="Se borrarán todos sus datos y sus fotos."
          confirmLabel="Quitar"
          tone="destructive"
          onConfirm={removeSingle}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}

export function QuestionObservationsProvider({
  definition,
  ref,
  children,
}: {
  definition: FormDefinition;
  ref?: Ref<QuestionObservations>;
  children: ReactNode;
}) {
  const { getValues, setValue } = useFormContext<FormValues>();
  const readOnly = useFormReadOnly();
  const [openName, setOpenName] = useState<string | null>(null);
  const node = definition.questionObservations;

  const keyOf = useCallback(
    (name: string) => (node ? questionKey(name, getValues(), definition) : undefined),
    [definition, getValues, node],
  );

  const open = useCallback(
    (name: string, add = false) => {
      if (!node) return;
      const values = getValues();
      const key = questionKey(name, values, definition);
      if (!key) return;
      if (add && entriesOf(values, key).length === 0) {
        setValue(node.id, [
          ...rowsOf(values[node.id]),
          blankObservation(node.children, { question: key }),
        ]);
      }
      setOpenName(name);
    },
    [definition, getValues, node, setValue],
  );

  const value = useMemo(
    () => ({ enabled: Boolean(node) && !readOnly, open, keyOf }),
    [keyOf, node, open, readOnly],
  );

  useImperativeHandle(ref, () => value, [value]);

  return (
    <QuestionObservationsContext.Provider value={value}>
      {children}
      {node && openName ? (
        <QuestionObservationsDialog
          key={openName}
          definition={definition}
          node={node}
          name={openName}
          onClose={() => setOpenName(null)}
        />
      ) : null}
    </QuestionObservationsContext.Provider>
  );
}
