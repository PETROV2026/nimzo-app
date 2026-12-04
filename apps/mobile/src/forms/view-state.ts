export type ViewState = {
  has: (key: string) => boolean;
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
  subscribe: (key: string, listener: () => void) => () => void;
};

export function createViewState(): ViewState {
  const values = new Map<string, unknown>();
  const listeners = new Map<string, Set<() => void>>();
  return {
    has: (key) => values.has(key),
    get: (key) => values.get(key),
    set(key, value) {
      if (values.has(key) && Object.is(values.get(key), value)) return;
      values.set(key, value);
      for (const listener of listeners.get(key) ?? []) listener();
    },
    subscribe(key, listener) {
      const set = listeners.get(key) ?? new Set();
      set.add(listener);
      listeners.set(key, set);
      return () => {
        set.delete(listener);
      };
    },
  };
}

export function withoutIndex(indices: ReadonlySet<number>, index: number) {
  const next = new Set<number>();
  for (const item of indices) {
    if (item < index) next.add(item);
    else if (item > index) next.add(item - 1);
  }
  return next;
}

export function entryIndexOf(path: string, itemsId: string) {
  const [root, index, ...rest] = path.split('.');
  if (root !== itemsId || index === undefined || rest.length === 0) return undefined;
  const value = Number(index);
  return Number.isInteger(value) ? value : undefined;
}

export function itemsOpenKey(itemsId: string) {
  return `${itemsId}:open`;
}
