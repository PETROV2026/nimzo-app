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
