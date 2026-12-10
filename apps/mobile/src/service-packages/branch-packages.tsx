import { formDefinitionFor, formTitle, serviceFrequencyLabels } from '@nimzo/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSession } from '@/auth/session-provider';
import type { LocalBranch } from '@/clients/branches-db';
import type { LocalSystem } from '@/clients/systems-db';
import { useClients } from '@/clients/use-clients';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Icon } from '@/components/icon';
import { Button } from '@/components/button';
import { FormIcon } from '@/components/service-forms/form-icon';
import { useReports } from '@/reports/reports-db';
import { type LocalServiceForm, useServiceForms } from '@/service-forms/service-forms-db';
import {
  draftsLabel,
  type PackageLine,
  packageDrafts,
  packageLines,
  packageSummary,
  visitMessage,
  visitNote,
  visitPlan,
} from '@/service-packages/package-rules';
import type { LocalPackageForm, LocalServicePackage } from '@/service-packages/service-packages-db';
import { startVisit } from '@/service-packages/start-visit';
import { colors } from '@/theme';

type PackageRowProps = {
  label: string;
  summary: string;
  drafts: string | null;
  lines: PackageLine[];
  catalog: ReadonlyMap<string, LocalServiceForm>;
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

function PackageRow({
  label,
  summary,
  drafts,
  lines,
  catalog,
  open,
  divided,
  onToggle,
  onStart,
}: PackageRowProps) {
  return (
    <View className={divided ? 'border-t border-border' : undefined}>
      <View className="flex-row items-center gap-2 pr-4">
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={[label, summary, drafts].filter(Boolean).join(', ')}
          accessibilityState={{ expanded: open }}
          className="min-h-[88px] flex-1 flex-row items-center gap-3 py-4 pl-6 pr-2 active:bg-surface"
        >
          <View className="flex-1 gap-1">
            <Text className="font-sans-semibold text-xl text-foreground">{label}</Text>
            <Text className="font-sans text-base text-muted">{summary}</Text>
            {drafts ? (
              <View className="mt-1 flex-row items-center gap-1.5 self-start rounded-full bg-border/60 px-3 py-1">
                <Icon name="time-outline" size={16} color={colors.muted} />
                <Text className="font-sans-semibold text-sm text-muted">{drafts}</Text>
              </View>
            ) : null}
          </View>
          <Icon
            name={open ? 'chevron-up' : 'chevron-down'}
            size={22}
            color={colors['border-strong']}
          />
        </Pressable>
        {onStart ? (
          <Button
            variant="outline"
            icon="play-circle-outline"
            label="Iniciar visita"
            accessibilityLabel={`Iniciar visita ${label.toLowerCase()}`}
            onPress={onStart}
          />
        ) : null}
      </View>
      {open ? (
        <View className="border-t border-border bg-surface py-2">
          {lines.map((line) => (
            <View key={line.id} className="flex-row items-center gap-4 px-6 py-2.5">
              {line.title ? (
                <FormIcon form={catalog.get(line.formCode)} size={40} />
              ) : (
                <View className="size-10 items-center justify-center">
                  <Icon name="alert-circle-outline" size={26} color={colors.muted} />
                </View>
              )}
              <View className="flex-1 gap-0.5">
                <Text
                  className={`font-sans-medium text-base ${line.title ? 'text-foreground' : 'text-muted'}`}
                >
                  {line.title ?? 'Formato no disponible en este dispositivo'}
                </Text>
                {line.system ? (
                  <Text className="font-sans text-sm text-muted">Sistema: {line.system}</Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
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
  const session = useSession();
  const profileSignaturePath =
    session.status === 'signed-in' ? (session.profile?.signaturePath ?? null) : null;
  const catalog = useServiceForms();
  const drafts = useReports(technicianId, 'draft');
  const client = useClients(technicianId).find((item) => item.id === branch.clientId);

  const titles = new Map(catalog.map((form) => [form.code, formTitle(form)]));
  const byCode = new Map(catalog.map((form) => [form.code, form]));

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
      profileSignaturePath,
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
          summary={packageSummary(forms.get(item.id) ?? [])}
          drafts={draftsLabel(packageDrafts(drafts, item.id))}
          lines={linesFor(item.id)}
          catalog={byCode}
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
