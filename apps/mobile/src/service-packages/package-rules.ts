import type { ServiceFrequency } from '@nimzo/shared';

export function sortByFrequency<T extends { frequency: ServiceFrequency }>(
  packages: readonly T[],
  order: readonly ServiceFrequency[],
) {
  return [...packages].sort((a, b) => order.indexOf(a.frequency) - order.indexOf(b.frequency));
}

export function groupByPackage<T extends { packageId: string }>(forms: readonly T[]) {
  const groups = new Map<string, T[]>();
  for (const form of forms)
    groups.set(form.packageId, [...(groups.get(form.packageId) ?? []), form]);
  return groups;
}

export function formsCount(count: number) {
  return count === 1 ? '1 formato' : `${count} formatos`;
}

export type PackageLine = { id: string; title: string | null; system?: string };

export function packageLines(
  forms: readonly { id: string; formCode: string; systemId: string | null }[],
  titles: ReadonlyMap<string, string>,
  systems: readonly { id: string; name: string }[],
): PackageLine[] {
  return forms
    .map((form) => ({
      id: form.id,
      title: titles.get(form.formCode) ?? null,
      system: systems.find((system) => system.id === form.systemId)?.name,
    }))
    .sort((a, b) => {
      if (a.title === null || b.title === null) {
        return Number(a.title === null) - Number(b.title === null);
      }
      return a.title.localeCompare(b.title, 'es');
    });
}
