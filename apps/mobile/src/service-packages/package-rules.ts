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

export type PackageLine = { id: string; formCode: string; title: string | null; system?: string };

export function packageLines(
  forms: readonly { id: string; formCode: string; systemId: string | null }[],
  titles: ReadonlyMap<string, string>,
  systems: readonly { id: string; name: string }[],
): PackageLine[] {
  return forms
    .map((form) => ({
      id: form.id,
      formCode: form.formCode,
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

type PlanForm = { formCode: string; systemId: string | null };
type PlanSystem = { id: string; name: string; isActive: boolean };

export type CatalogEntry = { title: string; version: number };
export type VisitReport<S> = CatalogEntry & { formCode: string; system: S | null };
export type SkippedForm = { title: string | null; system?: string };

export function visitPlan<S extends PlanSystem>(
  forms: readonly PlanForm[],
  catalog: ReadonlyMap<string, CatalogEntry>,
  systems: readonly S[],
) {
  const create: VisitReport<S>[] = [];
  const skipped: SkippedForm[] = [];
  for (const form of forms) {
    const entry = catalog.get(form.formCode);
    const system = systems.find((item) => item.id === form.systemId) ?? null;
    const systemGone = form.systemId !== null && !system?.isActive;
    if (entry && !systemGone) create.push({ ...entry, formCode: form.formCode, system });
    else skipped.push({ title: entry?.title ?? null, system: system?.name });
  }
  create.sort((a, b) => a.title.localeCompare(b.title, 'es'));
  return { create, skipped };
}

export function packageDrafts(
  drafts: readonly { servicePackageId: string | null }[],
  packageId: string,
) {
  return drafts.filter((report) => report.servicePackageId === packageId).length;
}

function servicesCount(count: number) {
  return count === 1 ? '1 servicio' : `${count} servicios`;
}

export function createdLabel(count: number) {
  return count === 1 ? '1 servicio creado' : `${count} servicios creados`;
}

function withSystem(title: string, system?: string) {
  return system ? `${title} (${system})` : title;
}

export function visitMessage(
  branchName: string,
  reports: readonly VisitReport<{ name: string }>[],
) {
  if (reports.length === 0) {
    return 'Ningún formato de este paquete está disponible en este dispositivo.';
  }
  const list = reports.map((report) => withSystem(report.title, report.system?.name));
  return `Se crearán ${servicesCount(reports.length)} para ${branchName}: ${list.join(', ')}.`;
}

export function visitNote(drafts: number, skipped: readonly SkippedForm[]) {
  const notes: string[] = [];
  if (drafts > 0) notes.push(`Ya tienes ${servicesCount(drafts)} de este paquete en Activos.`);
  if (skipped.length > 0) {
    const list = skipped.map((item) =>
      withSystem(item.title ?? 'Formato desactivado', item.system),
    );
    const verb = skipped.length === 1 ? 'No se creará' : 'No se crearán';
    notes.push(`${verb}: ${list.join(', ')}. Su formato o su sistema ya no está disponible.`);
  }
  return notes.length > 0 ? notes.join('\n\n') : undefined;
}

export function packageSummary(forms: readonly { systemId: string | null }[]) {
  if (forms.length === 0) return 'Sin formatos';
  const systems = new Set(forms.flatMap((form) => (form.systemId ? [form.systemId] : []))).size;
  if (systems === 0) return formsCount(forms.length);
  return `${formsCount(forms.length)} para ${systems === 1 ? '1 sistema' : `${systems} sistemas`}`;
}

export function draftsLabel(count: number) {
  if (count === 0) return null;
  return `${servicesCount(count)} en Activos`;
}
