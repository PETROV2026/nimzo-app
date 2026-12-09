import { formDefinitionFor, formTitle, serviceFrequencyLabels } from '@nimzo/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { LocalBranch } from '@/clients/branches-db';
import type { LocalSystem } from '@/clients/systems-db';
import { useClients } from '@/clients/use-clients';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Icon } from '@/components/icon';
import { TextAction } from '@/components/text-action';
import { useReports } from '@/reports/reports-db';
import { type LocalServiceForm, useServiceForms } from '@/service-forms/service-forms-db';
import {
  formsCount,
  type PackageLine,
  packageDrafts,
  packageLines,
  visitMessage,
  visitNote,
  visitPlan,
} from '@/service-packages/package-rules';
import type { LocalPackageForm, LocalServicePackage } from '@/service-packages/service-packages-db';
import { startVisit } from '@/service-packages/start-visit';
import { colors } from '@/theme';

type PackageRowProps = {
  label: string;
  lines: PackageLine[];
  open: boolean;
  divided: boolean;
  onToggle: () => void;
  onStart?: () => void;
};

type BranchPackagesProps = {
  technicianId: string;
  branch: LocalBranch;
  packages: LocalServicePackage[];
  forms: Map<string, LocalPackageForm[]>;
  systems: LocalSystem[];
};

type Visit = {
  packageId: string;
  label: string;
  plan: ReturnType<typeof visitPlan<LocalSystem>>;
  drafts: number;
};

function catalogEntries(catalog: readonly LocalServiceForm[]) {
  return new Map(
    catalog.flatMap((form) => {
      const definition = formDefinitionFor(form.code);
      return definition
        ? [[form.code, { title: formTitle(form), version: definition.version }] as const]
        : [];
    }),
  );
}

function PackageRow({ label, lines, open, divided, onToggle, onStart }: PackageRowProps) {
  const summary = `${label} · ${formsCount(lines.length)}`;

  return (
    <View className={divided ? 'border-t border-border' : undefined}>
      <View className="flex-row items-center pr-3">
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={summary}
          accessibilityState={{ expanded: open }}
          className="min-h-[72px] flex-1 flex-row items-center gap-4 py-3 pl-6 pr-3 active:bg-surface"
        >
          <Text className="flex-1 font-sans-semibold text-lg text-foreground">{summary}</Text>
          <Icon
            name={open ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors['border-strong']}
          />
        </Pressable>
        {onStart ? (
          <View className="justify-center">
            <TextAction
              label="Iniciar visita"
              icon="play-circle-outline"
              accessibilityLabel={`Iniciar visita ${label.toLowerCase()}`}
              onPress={onStart}
            />
          </View>
        ) : null}
      </View>
      {open
        ? lines.map((line) => (
            <View key={line.id} className="gap-0.5 border-t border-border bg-surface px-6 py-3">
              {line.title ? (
                <Text className="font-sans-medium text-base text-foreground">{line.title}</Text>
              ) : (
                <Text className="font-sans-medium text-base text-muted">
                  Formato no disponible en este dispositivo
                </Text>
              )}
              {line.system ? (
                <Text className="font-sans text-base text-muted">{line.system}</Text>
              ) : null}
            </View>
          ))
        : null}
    </View>
  );
}

export function BranchPackages({
  technicianId,
  branch,
  packages,
  forms,
  systems,
}: BranchPackagesProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [visit, setVisit] = useState<Visit | null>(null);
  const catalog = useServiceForms();
  const drafts = useReports(technicianId, 'draft');
  const client = useClients(technicianId).find((item) => item.id === branch.clientId);

  const titles = new Map(catalog.map((form) => [form.code, formTitle(form)]));

  function linesFor(packageId: string) {
    return packageLines(forms.get(packageId) ?? [], titles, systems);
  }

  function askVisit(item: LocalServicePackage) {
    setVisit({
      packageId: item.id,
      label: serviceFrequencyLabels[item.frequency],
      plan: visitPlan(forms.get(item.id) ?? [], catalogEntries(catalog), systems),
      drafts: packageDrafts(drafts, item.id),
    });
  }

  function confirmVisit() {
    if (!visit) return;
    setVisit(null);
    if (!client || visit.plan.create.length === 0) return;
    startVisit({
      technicianId,
      client,
      branch,
      packageId: visit.packageId,
      reports: visit.plan.create,
    });
    const created = String(visit.plan.create.length);
    router.navigate({ pathname: '/services', params: { section: 'active', created } });
  }

  return (
    <View>
      {packages.map((item, index) => (
        <PackageRow
          key={item.id}
          label={serviceFrequencyLabels[item.frequency]}
          lines={linesFor(item.id)}
          open={openId === item.id}
          divided={index > 0}
          onToggle={() => setOpenId(openId === item.id ? null : item.id)}
          onStart={branch.isActive ? () => askVisit(item) : undefined}
        />
      ))}
      {visit ? (
        <ConfirmDialog
          title={`¿Iniciar visita ${visit.label.toLowerCase()}?`}
          message={visitMessage(branch.name, visit.plan.create)}
          note={visitNote(visit.drafts, visit.plan.skipped)}
          confirmLabel={visit.plan.create.length > 0 ? 'Iniciar visita' : 'Entendido'}
          onConfirm={confirmVisit}
          onClose={() => setVisit(null)}
        />
      ) : null}
    </View>
  );
}
