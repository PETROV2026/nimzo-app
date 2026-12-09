import { formTitle, serviceFrequencyLabels } from '@nimzo/shared';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { LocalSystem } from '@/clients/systems-db';
import { Icon } from '@/components/icon';
import { useServiceForms } from '@/service-forms/service-forms-db';
import { formsCount, type PackageLine, packageLines } from '@/service-packages/package-rules';
import type { LocalPackageForm, LocalServicePackage } from '@/service-packages/service-packages-db';
import { colors } from '@/theme';

type PackageRowProps = {
  label: string;
  lines: PackageLine[];
  open: boolean;
  divided: boolean;
  onToggle: () => void;
};

type BranchPackagesProps = {
  packages: LocalServicePackage[];
  forms: Map<string, LocalPackageForm[]>;
  systems: LocalSystem[];
};

function PackageRow({ label, lines, open, divided, onToggle }: PackageRowProps) {
  const summary = `${label} · ${formsCount(lines.length)}`;

  return (
    <View className={divided ? 'border-t border-border' : undefined}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={summary}
        accessibilityState={{ expanded: open }}
        className="min-h-[72px] flex-row items-center gap-4 px-6 py-3 active:bg-surface"
      >
        <Text className="flex-1 font-sans-semibold text-lg text-foreground">{summary}</Text>
        <Icon
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors['border-strong']}
        />
      </Pressable>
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

export function BranchPackages({ packages, forms, systems }: BranchPackagesProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const catalog = useServiceForms();

  const titles = new Map(catalog.map((form) => [form.code, formTitle(form)]));

  function linesFor(packageId: string) {
    return packageLines(forms.get(packageId) ?? [], titles, systems);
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
        />
      ))}
    </View>
  );
}
