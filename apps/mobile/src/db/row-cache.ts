export function createRowCache<Row, Item>(
  idOf: (row: Row) => string,
  versionOf: (row: Row) => string,
  build: (row: Row) => Item,
) {
  let cached = new Map<string, { version: string; item: Item }>();

  return {
    map(rows: readonly Row[]): Item[] {
      const next = new Map<string, { version: string; item: Item }>();
      const items = rows.map((row) => {
        const id = idOf(row);
        const version = versionOf(row);
        const previous = cached.get(id);
        const item = previous?.version === version ? previous.item : build(row);
        next.set(id, { version, item });
        return item;
      });
      cached = next;
      return items;
    },
  };
}
