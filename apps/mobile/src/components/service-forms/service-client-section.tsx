import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { Button } from '@/components/button';
import { BranchFormDialog } from '@/components/clients/branch-form-dialog';
import { Icon, type IconName } from '@/components/icon';
import { SelectField } from '@/components/select-field';
import { TextAction } from '@/components/text-action';
import { type BranchDetails, createBranch } from '@/clients/branches-db';
import { branchPlace, useBranches, useClients, useSystems } from '@/clients/use-clients';
import { type ServiceSelection, serviceChoices } from '@/service-forms/new-service';
import { colors } from '@/theme';

const searchThreshold = 7;

export type ServiceTarget = { clientId: string; branchId: string; systemId: string | null };

function useCatalog(technicianId: string) {
  return {
    clients: useClients(technicianId),
    branches: useBranches(technicianId),
    systems: useSystems(technicianId),
  };
}

export function useServiceTargetComplete(technicianId: string, target: ServiceTarget | null) {
  const { clients, branches, systems } = useCatalog(technicianId);
  if (!target) return false;
  return serviceChoices(clients, branches, systems, target).ready;
}

export function EditServiceButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Editar cliente y sucursal"
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-2 rounded-lg border-2 border-border-strong px-4 active:bg-surface"
    >
      <Icon name="pencil-outline" size={20} color={colors.foreground} />
      <Text className="font-sans-semibold text-base text-foreground">Editar</Text>
    </Pressable>
  );
}

export function PendingServiceBadge() {
  return (
    <View className="rounded-full bg-accent/30 px-3 py-1">
      <Text className="font-sans-semibold text-sm text-foreground">Por elegir</Text>
    </View>
  );
}

function ContactItem({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Icon name={icon} size={18} color={colors.muted} />
      <Text className="font-sans text-base text-foreground">{text}</Text>
    </View>
  );
}

function DetailColumn({
  icon,
  label,
  title,
  lines,
}: {
  icon: IconName;
  label: string;
  title: string;
  lines: (string | null | undefined)[];
}) {
  const shown = lines.filter((line): line is string => Boolean(line && line.trim()));
  return (
    <View className="flex-1 flex-row gap-3">
      <Icon name={icon} size={22} color={colors['primary-strong']} />
      <View className="flex-1 gap-1">
        <Text className="font-sans-medium text-sm text-muted">{label}</Text>
        <Text className="font-sans-semibold text-lg text-foreground">{title}</Text>
        {shown.map((line) => (
          <Text key={line} className="font-sans text-base text-muted">
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function ServiceSummary({
  technicianId,
  target,
}: {
  technicianId: string;
  target: ServiceTarget;
}) {
  const { clients, branches } = useCatalog(technicianId);
  const client = clients.find((item) => item.id === target.clientId);
  const branch = branches.find((item) => item.id === target.branchId);
  if (!client || !branch) return null;
  const contact = [
    client.contact_name ? { icon: 'person-outline' as const, text: client.contact_name } : null,
    client.contact_phone ? { icon: 'call-outline' as const, text: client.contact_phone } : null,
    client.contact_email ? { icon: 'mail-outline' as const, text: client.contact_email } : null,
  ].filter((item) => item !== null);

  return (
    <View className="gap-5">
      <View className="flex-row items-start gap-4">
        <View className="size-12 items-center justify-center rounded-xl bg-primary/10">
          <Icon name="business-outline" size={24} color={colors['primary-strong']} />
        </View>
        <View className="flex-1 gap-2">
          <View className="gap-0.5">
            <Text className="font-sans-medium text-sm text-muted">Cliente</Text>
            <Text className="font-sans-bold text-2xl text-foreground">{client.name}</Text>
          </View>
          {contact.length > 0 ? (
            <View className="flex-row flex-wrap gap-x-6 gap-y-1">
              {contact.map((item) => (
                <ContactItem key={item.text} icon={item.icon} text={item.text} />
              ))}
            </View>
          ) : null}
        </View>
      </View>
      <View className="h-px bg-border" />
      <DetailColumn
        icon="location-outline"
        label="Sucursal"
        title={branch.name}
        lines={[branch.address, branchPlace(branch)]}
      />
    </View>
  );
}

type ServicePickerProps = {
  technicianId: string;
  selection: ServiceSelection;
  onSelectionChange: (selection: ServiceSelection) => void;
  onSave: (target: ServiceTarget) => void;
  onCancel?: () => void;
};

export function ServicePicker({
  technicianId,
  selection,
  onSelectionChange: setSelection,
  onSave,
  onCancel,
}: ServicePickerProps) {
  const { width } = useWindowDimensions();
  const { clients, branches, systems } = useCatalog(technicianId);
  const [addingBranch, setAddingBranch] = useState(false);
  const awaitingBranch = useRef(false);
  const choices = serviceChoices(clients, branches, systems, selection);
  const client = choices.clients.find((item) => item.id === choices.clientId);
  const cell = width >= 1000 ? 'flex-1' : 'w-full';

  useEffect(() => {
    if (!awaitingBranch.current || !choices.clientId || !choices.branchId) return;
    awaitingBranch.current = false;
    onSave({ clientId: choices.clientId, branchId: choices.branchId, systemId: null });
  }, [onSave, choices.clientId, choices.branchId]);

  function choose(next: typeof selection) {
    setSelection(next);
    const picked = serviceChoices(clients, branches, systems, next);
    if (picked.clientId && picked.branchId) {
      onSave({ clientId: picked.clientId, branchId: picked.branchId, systemId: null });
    }
  }

  function addBranch(details: BranchDetails) {
    if (!client) return;
    createBranch(technicianId, client.id, details);
    setAddingBranch(false);
    awaitingBranch.current = true;
  }

  if (choices.clients.length === 0) {
    return (
      <View className="flex-row flex-wrap items-center gap-4 rounded-xl bg-surface p-5">
        <Icon name="people-outline" size={32} color={colors['border-strong']} />
        <Text className="flex-1 font-sans-medium text-base text-foreground">
          Aún no tienes clientes. Agrega uno en Clientes para llenar este servicio.
        </Text>
        <Button
          variant="secondary"
          icon="people-outline"
          label="Ir a Clientes"
          onPress={() => router.navigate('/clients')}
        />
      </View>
    );
  }

  return (
    <View className="gap-5">
      <Text className="font-sans text-base text-muted">
        Elige para quién es este servicio. Al elegir la sucursal, sus datos se agregan al reporte.
      </Text>
      <View className={width >= 1000 ? 'flex-row items-start gap-4' : 'gap-4'}>
        <View className={cell}>
          <SelectField
            label="Cliente"
            placeholder="Elige el cliente"
            value={choices.clientId}
            options={choices.clients.map((item) => ({ value: item.id, label: item.name }))}
            onChange={(clientId) => choose({ clientId })}
            searchPlaceholder={
              choices.clients.length > searchThreshold ? 'Buscar cliente' : undefined
            }
          />
        </View>
        <View className={cell}>
          {client && choices.branches.length === 0 ? (
            <View className="gap-1">
              <Text className="font-sans-medium text-lg text-foreground">Sucursal</Text>
              <Text className="font-sans text-base text-muted">
                Este cliente no tiene sucursales.
              </Text>
              <TextAction
                icon="add"
                label="Agregar sucursal"
                onPress={() => setAddingBranch(true)}
              />
            </View>
          ) : (
            <SelectField
              label="Sucursal"
              placeholder={client ? 'Elige la sucursal' : 'Primero elige el cliente'}
              disabled={!client}
              value={choices.branchId}
              options={choices.branches.map((item) => ({
                value: item.id,
                label: item.name,
                description: branchPlace(item) || undefined,
              }))}
              onChange={(branchId) => choose({ ...selection, branchId, systemId: null })}
              searchPlaceholder={
                choices.branches.length > searchThreshold ? 'Buscar sucursal' : undefined
              }
            />
          )}
        </View>
      </View>
      {onCancel ? (
        <View className="flex-row justify-end">
          <Button variant="secondary" label="Cancelar" onPress={onCancel} />
        </View>
      ) : null}
      {addingBranch && client ? (
        <BranchFormDialog
          clientName={client.name}
          siblings={branches.filter((item) => item.clientId === client.id)}
          onSave={addBranch}
          onToggleActive={() => undefined}
          onClose={() => setAddingBranch(false)}
        />
      ) : null}
    </View>
  );
}
