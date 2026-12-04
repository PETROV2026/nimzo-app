import { companyLogoBucket, companyLogoSourceProblem } from '@nimzo/shared';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { LogoFile } from '@/auth/session-provider';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Icon } from '@/components/icon';
import { SectionHeader } from '@/components/section-header';
import { prepareCompanyLogo } from '@/lib/company-logo-image';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

type SignedLogo = { path: string; url: string | null } | null;

const logoSize = { width: 160, height: 60 };

function useLogoUrl(path: string | null) {
  const [signed, setSigned] = useState<SignedLogo>(null);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void supabase.storage
      .from(companyLogoBucket)
      .createSignedUrl(path, 300)
      .then(({ data }) => {
        if (!cancelled) setSigned({ path, url: data?.signedUrl ?? null });
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  return {
    loading: Boolean(path) && signed?.path !== path,
    url: signed?.path === path ? signed.url : null,
  };
}

function LogoImage({ uri }: { uri: string }) {
  return (
    <Image
      source={uri}
      contentFit="contain"
      contentPosition="left"
      style={logoSize}
      accessibilityLabel="Logotipo de tu empresa"
    />
  );
}

function EmptySlot({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cargar el logotipo de tu empresa"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ width: logoSize.width }}
      className={`min-h-16 flex-row items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-primary/5 px-3 active:bg-primary/15 ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon name="add" size={22} color={colors['primary-strong']} />
      <Text className="font-sans-semibold text-base text-primary-strong">Logotipo</Text>
    </Pressable>
  );
}

function Letterhead({
  logo,
  name,
  phone,
}: {
  logo: ReactNode;
  name: string;
  phone: string | null;
}) {
  return (
    <View className="mx-4 flex-row flex-wrap items-center gap-x-5 gap-y-3 border-b border-foreground py-4">
      <View style={{ minHeight: logoSize.height }} className="justify-center">
        {logo}
      </View>
      <View className="min-w-32 flex-1">
        <Text numberOfLines={1} className="font-sans-semibold text-base text-foreground">
          {name}
        </Text>
        {phone ? <Text className="font-sans text-sm text-muted">{phone}</Text> : null}
      </View>
      <View className="items-end">
        <Text className="font-sans text-sm text-muted">Reporte de servicio</Text>
        <Text className="font-sans-bold text-base text-foreground">Folio 000123</Text>
      </View>
    </View>
  );
}

function ReportPreview({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      className="overflow-hidden rounded-xl border border-border bg-background"
    >
      <View className="border-b border-border bg-surface px-4 py-2.5">
        <Text className="font-sans text-sm text-muted">{label}</Text>
      </View>
      {children}
      <View className="gap-2 px-4 pb-5 pt-4" importantForAccessibility="no-hide-descendants">
        <View className="h-3.5 w-3/5 rounded bg-border" />
        <View className="h-2 w-5/6 rounded bg-surface" />
        <View className="h-2 w-2/3 rounded bg-surface" />
      </View>
    </View>
  );
}

function RemoveAction({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-2 self-start rounded-lg px-3 active:bg-destructive/10 ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon name="trash-outline" size={22} color={colors.destructive} />
      <Text className="font-sans-semibold text-lg text-destructive">Eliminar logotipo</Text>
    </Pressable>
  );
}

type CompanyLogoCardProps = {
  path: string | null;
  name: string;
  phone: string | null;
  online: boolean;
  canEdit: boolean;
  onSave: (logo: LogoFile | null) => Promise<string | null>;
  onSaved: (title: string) => void;
};

export function CompanyLogoCard({
  path,
  name,
  phone,
  online,
  canEdit,
  onSave,
  onSaved,
}: CompanyLogoCardProps) {
  const { loading, url } = useLogoUrl(path);
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  async function save(logo: LogoFile | null) {
    setBusy(true);
    setProblem(undefined);
    const error = await onSave(logo);
    setBusy(false);
    setPending(null);
    setConfirming(false);
    if (error) setProblem(error);
    else onSaved(logo ? 'Logotipo guardado' : 'Logotipo eliminado');
  }

  async function pick() {
    setProblem(undefined);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images' }).catch(
      () => null,
    );
    if (!result) return setProblem('No fue posible abrir la galería. Inténtalo de nuevo.');
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    const sourceProblem = companyLogoSourceProblem({
      type: asset.mimeType ?? 'image/jpeg',
      width: asset.width,
      height: asset.height,
    });
    if (sourceProblem) return setProblem(sourceProblem);
    setBusy(true);
    const prepared = await prepareCompanyLogo(asset.uri, asset.width, asset.height).catch(
      () => null,
    );
    if (!prepared) {
      setBusy(false);
      return setProblem(
        'No fue posible ajustar la imagen al tamaño del reporte. Selecciona otra imagen de tu logotipo.',
      );
    }
    setPending(prepared.uri);
    await save(prepared);
  }

  const offline = Boolean(path) && !online && !url && !loading;
  const shown = pending ?? url;
  const logo = shown ? (
    <View>
      <LogoImage uri={shown} />
      {pending ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Guardando tu logotipo"
          className="absolute -inset-1 flex-row items-center justify-center gap-2 rounded-lg bg-background/80"
        >
          <ActivityIndicator color={colors['primary-strong']} />
          <Text className="font-sans-semibold text-sm text-primary-strong">Guardando…</Text>
        </View>
      ) : null}
    </View>
  ) : loading || (busy && !path) ? (
    <View style={logoSize} className="items-start justify-center">
      <ActivityIndicator color={colors.muted} />
    </View>
  ) : offline ? (
    <View style={logoSize} className="flex-row items-center gap-2">
      <Icon name="cloud-offline-outline" size={22} color={colors.muted} />
      <Text className="font-sans text-sm text-muted">Sin conexión</Text>
    </View>
  ) : (
    <EmptySlot disabled={!canEdit || busy} onPress={pick} />
  );

  return (
    <View className="gap-5 rounded-2xl border border-border bg-background p-6">
      <SectionHeader
        title="Logotipo de tu empresa"
        description="Se muestra en el encabezado de tus reportes en PDF."
        action={
          path ? (
            <Button
              variant="ghost"
              icon="image-outline"
              label="Cambiar logotipo"
              onPress={pick}
              disabled={!canEdit || busy}
            />
          ) : (
            <Button
              icon="image-outline"
              label="Cargar logotipo"
              onPress={pick}
              loading={busy}
              disabled={!canEdit || busy}
            />
          )
        }
      />
      <ReportPreview
        label={path || pending ? 'Vista previa en tus reportes' : 'Vista previa en tus reportes'}
      >
        <Letterhead logo={logo} name={name} phone={phone} />
      </ReportPreview>
      {problem ? (
        <View className="flex-row items-start gap-2">
          <Icon name="alert-circle-outline" size={22} color={colors.destructive} />
          <Text accessibilityRole="alert" className="flex-1 font-sans text-base text-destructive">
            {problem}
          </Text>
        </View>
      ) : null}
      {offline ? (
        <Text className="font-sans text-base text-muted">
          Tu logotipo se mostrará cuando se restablezca la conexión. Para modificarlo se requiere
          conexión.
        </Text>
      ) : path ? (
        <RemoveAction disabled={!canEdit || busy} onPress={() => setConfirming(true)} />
      ) : problem ? null : (
        <Text className="font-sans text-base text-muted">
          Selecciona una imagen de tu logotipo en formato PNG, JPG o WebP. Se ajustará
          automáticamente al tamaño del reporte.
        </Text>
      )}
      {confirming ? (
        <ConfirmDialog
          title="¿Eliminar tu logotipo?"
          message="Tus próximos reportes en PDF se generarán sin logotipo hasta que cargues uno nuevo."
          confirmLabel="Eliminar logotipo"
          tone="destructive"
          loading={busy}
          onConfirm={() => save(null)}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </View>
  );
}
