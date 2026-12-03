import { createContext, useCallback, useContext, useState, useSyncExternalStore } from 'react';
import type { ViewInstance } from 'react-native';
import type { FormProgress } from '@/forms/form-values';
import { createViewState, type ViewState } from '@/forms/view-state';

export type FormLayout = {
  numbers: ReadonlyMap<string, string>;
  registerField: (id: string) => (view: ViewInstance | null) => void;
};

export const FormLayoutContext = createContext<FormLayout>({
  numbers: new Map(),
  registerField: () => () => undefined,
});

export function useFormLayout() {
  return useContext(FormLayoutContext);
}

export const FormReadOnlyContext = createContext(false);

export function useFormReadOnly() {
  return useContext(FormReadOnlyContext);
}

export type FormScope = { prefix: string; hidden: ReadonlySet<string> };

export const FormScopeContext = createContext<FormScope>({ prefix: '', hidden: new Set() });

export function useFormScope() {
  return useContext(FormScopeContext);
}

export const FormProgressContext = createContext<FormProgress>({
  answered: 0,
  total: 0,
  report: { answered: 0, total: 0 },
  sections: [],
});

export function useFormProgress() {
  return useContext(FormProgressContext);
}

export const requiredMessage = 'Completa este campo';

export type QuestionObservations = {
  enabled: boolean;
  open: (name: string, add?: boolean) => void;
  keyOf: (name: string) => string | undefined;
};

export const QuestionObservationsContext = createContext<QuestionObservations>({
  enabled: false,
  open: () => undefined,
  keyOf: () => undefined,
});

export function useQuestionObservations() {
  return useContext(QuestionObservationsContext);
}

export const FormViewStateContext = createContext<ViewState | null>(null);

export function useFormViewState() {
  const shared = useContext(FormViewStateContext);
  const [local] = useState(createViewState);
  return shared ?? local;
}

export function useViewState<T>(key: string, initial: () => T) {
  const store = useFormViewState();
  const [fallback] = useState(initial);
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(key, listener),
    [store, key],
  );
  const read = useCallback(
    () => (store.has(key) ? (store.get(key) as T) : fallback),
    [store, key, fallback],
  );
  const value = useSyncExternalStore(subscribe, read);
  const update = useCallback(
    (next: T | ((current: T) => T)) =>
      store.set(key, typeof next === 'function' ? (next as (current: T) => T)(read()) : next),
    [store, key, read],
  );
  return [value, update] as const;
}
