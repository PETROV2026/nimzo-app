import {
  memo,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ScrollView,
  type ScrollViewInstance,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import Animated, { FadeIn, LayoutAnimationConfig, ReduceMotion } from 'react-native-reanimated';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { randomUUID } from 'expo-crypto';
import {
  conditionFields,
  customSectionsKey,
  fieldNumbers,
  type FormDefinition,
  type FormNode,
  formProgress,
  formSections,
  type FormValues,
  hiddenIds,
  missingRequired,
  pathAndParents,
  serviceTypeKey,
  visibleValues,
  withCompleteObservations,
  withRowIds,
} from '@nimzo/shared';
import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import {
  FormLayoutContext,
  FormProgressContext,
  FormReadOnlyContext,
  FormScopeContext,
  FormViewStateContext,
  type QuestionObservations,
  requiredMessage,
  useFormViewState,
} from '@/forms/form-context';
import { ItemsNode, ServiceTypePicker } from '@/forms/form-items';
import {
  BottomBar,
  itemsTitle,
  type ExtraTarget,
  type LeadTarget,
  type NavTarget,
  ProgressPill,
  SectionNav,
  useNavTargets,
} from '@/forms/form-navigation';
import { QuestionObservationsProvider } from '@/forms/question-observations-dialog';
import { NoteNode, Nodes, RenderNode, SheetNodes } from '@/forms/render-node';
import {
  adjacentTargets,
  closingSectionId,
  commentsSectionId,
  currentTarget,
  leadSectionId,
  type ReviewFocus,
  reviewFocus,
} from '@/forms/section-pages';
import { createViewState, entryIndexOf, itemsOpenKey } from '@/forms/view-state';
import { useKeyboardReveal } from '@/lib/use-keyboard-reveal';
import { useKeyboardVisible } from '@/lib/use-keyboard-visible';
import { colors } from '@/theme';

type FormRendererProps = {
  definition: FormDefinition;
  defaultValues?: FormValues;
  onValuesChange?: (values: FormValues) => void;
  header?: ReactNode;
  footer?: ReactNode;
  lead?: LeadSection;
  closing?: LeadSection;
  extraSections?: ExtraSection[];
  onFinish?: (values: FormValues) => void;
  scrollEnabled?: boolean;
  readOnly?: boolean;
};

export type LeadSection = LeadTarget & {
  complete: boolean;
  action?: ReactNode;
  children: ReactNode;
  onMissing?: () => void;
};

export type ExtraSection = ExtraTarget & { note?: string; aside?: ReactNode; content: ReactNode };

const legend = [
  { label: 'OK', meaning: 'Correcto', box: 'bg-primary-strong', text: 'text-on-primary' },
  { label: 'X', meaning: 'Incorrecto', box: 'bg-danger-strong', text: 'text-on-danger' },
  { label: 'N/A', meaning: 'No aplica', box: 'bg-muted', text: 'text-background' },
];

function Legend() {
  return (
    <View className="flex-row flex-wrap gap-x-6 gap-y-2">
      {legend.map((item) => (
        <View key={item.label} className="flex-row items-center gap-2">
          <View className={`min-w-12 items-center rounded-md px-2 py-1 ${item.box}`}>
            <Text className={`font-sans-bold text-sm ${item.text}`}>{item.label}</Text>
          </View>
          <Text className="font-sans-medium text-base text-foreground">{item.meaning}</Text>
        </View>
      ))}
    </View>
  );
}

function Intro({ instructions, showLegend }: { instructions?: string; showLegend: boolean }) {
  if (!instructions && !showLegend) return null;
  if (!instructions) {
    return (
      <View className="rounded-xl border border-border bg-background px-5 py-3">
        <Legend />
      </View>
    );
  }
  return (
    <View className="gap-4 rounded-xl border border-border bg-background p-5">
      <View className="flex-row items-start gap-3">
        <Icon name="information-circle-outline" size={22} color={colors.muted} />
        <Text className="flex-1 font-sans text-base text-muted">{instructions}</Text>
      </View>
      {showLegend ? <Legend /> : null}
    </View>
  );
}

type SectionCardProps = {
  id: string;
  title: string;
  number?: number;
  icon?: IconName;
  aside?: ReactNode;
  note?: string;
  children: ReactNode;
};

function SectionCard({ id, title, number, icon, aside, note, children }: SectionCardProps) {
  return (
    <View className="overflow-hidden rounded-2xl border border-border bg-background">
      <View className="flex-row items-center gap-3 border-b border-border px-5 py-4">
        {number ? (
          <View className="size-9 items-center justify-center rounded-full bg-foreground">
            <Text className="font-sans-bold text-base text-background">{number}</Text>
          </View>
        ) : icon ? (
          <View className="size-9 items-center justify-center rounded-full bg-foreground">
            <Icon name={icon} size={20} color={colors.background} />
          </View>
        ) : null}
        <View className="flex-1 gap-1">
          <Text accessibilityRole="header" className="font-sans-bold text-lg text-foreground">
            {title}
          </Text>
          {note ? <Text className="font-sans text-base text-muted">{note}</Text> : null}
        </View>
        {aside ?? <ProgressPill id={id} />}
      </View>
      <View className="gap-4 p-5">{children}</View>
    </View>
  );
}

function NoSectionsNote({ definition }: { definition: FormDefinition }) {
  const [type, custom] = useWatch<FormValues>({
    name: [serviceTypeKey, customSectionsKey],
  }) as unknown[];
  const sections = formSections(definition, {
    [serviceTypeKey]: type,
    [customSectionsKey]: custom,
  });
  if (definition.items || sections.length > 0) return null;
  return (
    <NoteNode
      tone="info"
      text="Elige el tipo de servicio para ver las secciones que debes llenar."
    />
  );
}

const SectionPage = memo(function SectionPage({
  id,
  definition,
  extraSections,
}: {
  id: string;
  definition: FormDefinition;
  extraSections?: ExtraSection[];
}) {
  const comments = useMemo<FormNode>(
    () => ({
      id: commentsSectionId,
      type: 'text',
      label: definition.commentsLabel,
      multiline: true,
    }),
    [definition.commentsLabel],
  );

  if (id === 'report') {
    return (
      <SectionCard id="report" title="Datos del reporte">
        <SheetNodes nodes={definition.report} />
      </SectionCard>
    );
  }
  if (id === 'header' && definition.header) {
    return (
      <SectionCard id="header" title="Encabezado">
        <SheetNodes nodes={definition.header} />
      </SectionCard>
    );
  }
  if (id === 'service_type' && definition.serviceType) {
    return (
      <>
        <SectionCard id="service_type" title={definition.serviceType.label}>
          <ServiceTypePicker
            serviceType={definition.serviceType}
            sections={definition.items?.sections ?? definition.sections}
          />
        </SectionCard>
        <NoSectionsNote definition={definition} />
      </>
    );
  }
  if (id === 'items' && definition.items) {
    return (
      <SectionCard id="items" title={itemsTitle(definition)}>
        <ItemsNode definition={definition} />
      </SectionCard>
    );
  }
  if (id === commentsSectionId) {
    return (
      <SectionCard id={commentsSectionId} title={definition.commentsLabel}>
        <RenderNode node={comments} />
      </SectionCard>
    );
  }
  const extra = extraSections?.find((item) => item.id === id);
  if (extra) {
    return (
      <SectionCard
        id={extra.id}
        title={extra.title}
        icon={extra.icon}
        note={extra.note}
        aside={extra.aside}
      >
        {extra.content}
      </SectionCard>
    );
  }
  const section = definition.sections.find((item) => item.id === id);
  if (!section) return null;
  return (
    <SectionCard
      id={section.id}
      number={definition.sections.indexOf(section) + 1}
      title={section.title}
      note={section.note}
    >
      <Nodes nodes={section.children} />
    </SectionCard>
  );
});

type PagerProps = {
  index: number;
  total: number;
  previous?: NavTarget;
  next?: NavTarget;
  onSelect: (id: string) => void;
};

function Pager({ index, total, previous, next, onSelect }: PagerProps) {
  if (total < 2) return null;
  return (
    <View className="gap-3 pt-2">
      <View className="flex-row items-center gap-4">
        {previous ? (
          <Button
            variant="outline"
            icon="chevron-back"
            label="Anterior"
            onPress={() => onSelect(previous.id)}
          />
        ) : null}
        {next ? (
          <View className="ml-auto shrink">
            <Button
              icon="chevron-forward"
              iconPosition="end"
              label={`Siguiente`}
              //label={`Siguiente: ${next.title}`}
              onPress={() => onSelect(next.id)}
            />
          </View>
        ) : null}
      </View>
      <Text className="text-center font-sans text-sm text-muted">
        Sección {index + 1} de {total}
      </Text>
    </View>
  );
}

function closestView(views: ReadonlyMap<string, ViewInstance>, id: string) {
  for (const path of pathAndParents(id)) {
    const view = views.get(path);
    if (view) return view;
  }
  return undefined;
}

function RootScope({ definition, children }: { definition: FormDefinition; children: ReactNode }) {
  const fields = useMemo(
    () => [...conditionFields(definition), serviceTypeKey, customSectionsKey],
    [definition],
  );
  const watched: readonly unknown[] = useWatch<FormValues>({ name: fields });
  const scope = useMemo(() => {
    const values = Object.fromEntries(fields.map((field, index) => [field, watched[index]]));
    return { prefix: '', hidden: hiddenIds(definition, values) };
  }, [definition, fields, watched]);
  return <FormScopeContext.Provider value={scope}>{children}</FormScopeContext.Provider>;
}

function extraProgress(complete: boolean | undefined) {
  return complete === undefined ? undefined : { answered: complete ? 1 : 0, total: 1 };
}

function ProgressProvider({
  definition,
  leadComplete,
  closingComplete,
  children,
}: {
  definition: FormDefinition;
  leadComplete?: boolean;
  closingComplete?: boolean;
  children: ReactNode;
}) {
  const values = useWatch<FormValues>();
  const progress = useMemo(() => {
    const base = formProgress(definition, values);
    const lead = extraProgress(leadComplete);
    const closing = extraProgress(closingComplete);
    const extras = [lead, closing].filter((item) => item !== undefined);
    return {
      ...base,
      lead,
      closing,
      answered: base.answered + extras.reduce((total, item) => total + item.answered, 0),
      total: base.total + extras.length,
    };
  }, [definition, leadComplete, closingComplete, values]);
  return <FormProgressContext.Provider value={progress}>{children}</FormProgressContext.Provider>;
}

type FormPagesProps = Omit<FormRendererProps, 'defaultValues' | 'onValuesChange'> & {
  fieldViews: RefObject<Map<string, ViewInstance>>;
  observations: RefObject<QuestionObservations | null>;
  showLegend: boolean;
};

type Page = { id: string; ids: string[]; focus?: ReviewFocus };

const pageEntering = FadeIn.duration(150).reduceMotion(ReduceMotion.System);

function FormPages({
  definition,
  header,
  footer,
  lead,
  closing,
  extraSections,
  onFinish,
  scrollEnabled = true,
  readOnly = false,
  fieldViews,
  observations,
  showLegend,
}: FormPagesProps) {
  const { getValues, setError, clearErrors } = useFormContext<FormValues>();
  const { width, height } = useWindowDimensions();
  const keyboardVisible = useKeyboardVisible();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<ViewInstance>(null);
  const { keyboard, scrollProps } = useKeyboardReveal(scrollRef, contentRef);
  const [missing, setMissing] = useState<number | null>(null);
  const landscape = width > height;
  const targets = useNavTargets(
    definition,
    lead ? { title: lead.title, icon: lead.icon } : undefined,
    closing ? { title: closing.title, icon: closing.icon } : undefined,
    extraSections,
  );
  const ids = targets.map((target) => target.id);
  const viewState = useFormViewState();
  const [page, setPage] = useState<Page>(() => ({ id: lead ? leadSectionId : 'report', ids }));
  const active = currentTarget(ids, page.id, page.ids);
  if (active !== page.id) setPage({ id: active, ids });
  else if (page.ids.join('|') !== ids.join('|')) setPage({ ...page, ids });
  const { index, previous, next } = adjacentTargets(targets, active);
  const isQuestionPage = (id: string) =>
    id === 'items' || definition.sections.some((section) => section.id === id);
  const firstQuestionPage = ids.find(isQuestionPage);

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [active]);

  function scrollToY(y: number) {
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });
  }

  function reveal(focus: ReviewFocus) {
    const view = focus.field ? closestView(fieldViews.current, focus.field) : undefined;
    const content = contentRef.current;
    if (view && content) view.measureLayout(content, (_x, y) => scrollToY(y));
    else scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (focus.question) observations.current?.open(focus.question);
  }

  function show(id: string) {
    if (id === active) scrollRef.current?.scrollTo({ y: 0, animated: true });
    else setPage({ id, ids });
  }

  function openEntryOf(field: string | undefined) {
    const items = definition.items;
    const entry = items && field ? entryIndexOf(field, items.id) : undefined;
    if (!items || entry === undefined) return false;
    const key = itemsOpenKey(items.id);
    const opening = viewState.get(key) !== entry;
    viewState.set(key, entry);
    return opening;
  }

  function focusOn(focus: ReviewFocus) {
    const opening = openEntryOf(focus.field);
    if (focus.page === active && !opening) reveal(focus);
    else setPage({ id: focus.page, ids, focus });
  }

  function onPageLayout() {
    const focus = page.focus;
    if (!focus || focus.page !== active) return;
    setPage({ id: active, ids });
    reveal(focus);
  }

  function review() {
    const values = getValues();
    const missingIds = missingRequired(definition, values);
    clearErrors();
    for (const id of missingIds) setError(id, { type: 'required', message: requiredMessage });
    const leadMissing = Boolean(lead && !lead.complete);
    const closingMissing = Boolean(closing && !closing.complete);
    if (closingMissing) closing?.onMissing?.();
    const total = missingIds.length + (leadMissing ? 1 : 0) + (closingMissing ? 1 : 0);
    setMissing(total);
    const focus = reviewFocus({
      definition,
      values,
      missing: missingIds,
      order: ids,
      leadMissing,
      closingMissing,
    });
    if (focus && ids.includes(focus.page)) focusOn(focus);
    return total;
  }

  function finish() {
    if (review() === 0) onFinish?.(getValues());
  }

  const card =
    active === leadSectionId && lead ? (
      <SectionCard id={leadSectionId} title={lead.title} icon={lead.icon} aside={lead.action}>
        {lead.children}
      </SectionCard>
    ) : active === closingSectionId && closing ? (
      <SectionCard
        id={closingSectionId}
        title={closing.title}
        icon={closing.icon}
        aside={closing.action}
      >
        {closing.children}
      </SectionCard>
    ) : (
      <SectionPage id={active} definition={definition} extraSections={extraSections} />
    );

  return (
    <View className="flex-1 bg-canvas">
      <View className={landscape ? 'flex-1 flex-row' : 'flex-1'}>
        <SectionNav
          targets={targets}
          active={active}
          onSelect={(id) => show(id)}
          layout={landscape ? 'side' : 'top'}
        />
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          {...scrollProps}
          contentContainerStyle={{ paddingBottom: keyboard }}
        >
          <View ref={contentRef} collapsable={false} className="gap-5 p-5 pb-10">
            {header}
            <LayoutAnimationConfig skipEntering>
              <Animated.View
                key={active}
                entering={pageEntering}
                onLayout={onPageLayout}
                className="gap-5"
              >
                {isQuestionPage(active) ? (
                  <Intro
                    instructions={
                      active === firstQuestionPage ? definition.instructions : undefined
                    }
                    showLegend={showLegend}
                  />
                ) : null}
                {card}
                <Pager
                  index={index}
                  total={targets.length}
                  previous={previous}
                  next={next}
                  onSelect={(id) => show(id)}
                />
              </Animated.View>
            </LayoutAnimationConfig>
            {footer}
          </View>
        </ScrollView>
      </View>
      {keyboardVisible || (readOnly && !onFinish) ? null : (
        <BottomBar missing={missing} onReview={review} onFinish={onFinish ? finish : undefined} />
      )}
    </View>
  );
}

export function FormRenderer({
  definition,
  defaultValues,
  onValuesChange,
  readOnly = false,
  ...pages
}: FormRendererProps) {
  const [initialValues] = useState(() =>
    withCompleteObservations(definition, withRowIds(definition, defaultValues ?? {}, randomUUID)),
  );
  const form = useForm<FormValues>({ defaultValues: initialValues });
  const [viewState] = useState(createViewState);
  const { subscribe, getValues } = form;
  const observations = useRef<QuestionObservations>(null);
  const fieldViews = useRef(new Map<string, ViewInstance>());
  const numbers = useMemo(() => fieldNumbers(definition), [definition]);

  const registerField = useCallback(
    (id: string) => (view: ViewInstance | null) => {
      if (view) fieldViews.current.set(id, view);
      else fieldViews.current.delete(id);
    },
    [],
  );

  const layout = useMemo(() => ({ numbers, registerField }), [numbers, registerField]);

  useEffect(() => {
    if (!onValuesChange) return;
    onValuesChange(visibleValues(definition, getValues()));
    return subscribe({
      formState: { values: true },
      callback: ({ values }) => onValuesChange(visibleValues(definition, values)),
    });
  }, [definition, getValues, onValuesChange, subscribe]);

  return (
    <FormProvider {...form}>
      <FormLayoutContext.Provider value={layout}>
        <FormViewStateContext.Provider value={viewState}>
          <FormReadOnlyContext.Provider value={readOnly}>
            <RootScope definition={definition}>
              <QuestionObservationsProvider definition={definition} ref={observations}>
                <ProgressProvider
                  definition={definition}
                  leadComplete={pages.lead?.complete}
                  closingComplete={pages.closing?.complete}
                >
                  <FormPages
                    {...pages}
                    definition={definition}
                    readOnly={readOnly}
                    fieldViews={fieldViews}
                    observations={observations}
                    showLegend={numbers.size > 0}
                  />
                </ProgressProvider>
              </QuestionObservationsProvider>
            </RootScope>
          </FormReadOnlyContext.Provider>
        </FormViewStateContext.Provider>
      </FormLayoutContext.Provider>
    </FormProvider>
  );
}
