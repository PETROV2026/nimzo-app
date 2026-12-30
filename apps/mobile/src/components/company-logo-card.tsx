import { companyLogoSourceProblem } from '@nimzo/shared';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { LogoFile } from '@/auth/session-provider';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Icon } from '@/components/icon';
import { SectionHeader } from '@/components/section-header';
import { cacheCompanyLogo, cachedCompanyLogo } from '@/lib/company-logo-cache';
import { prepareCompanyLogo } from '@/lib/company-logo-image';
import { colors } from '@/theme';

type LoadedLogo = { path: string; uri: string | null } | null;

const plateHeight = 176;
const logoFrame = { width: '100%', maxWidth: 360, height: 120 } as const;

function useLogoUri(path: string | null, online: boolean) {
  const [loaded, setLoaded] = useState<LoadedLogo>(null);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void cacheCompanyLogo(path)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setLoaded({ path, uri: cachedCompanyLogo(path)?.uri ?? null });
      });
    return () => {
      cancelled = true;
    };
  }, [path, online]);

  return {
    loading: Boolean(path) && loaded?.path !== path,
    uri: loaded?.path === path ? loaded.uri : null,
  };
}

function Plate({ children }: { children: ReactNode }) {
  return (
    <View
      style={{ height: plateHeight }}
      className="items-center justify-center rounded-xl border border-border bg-background px-6"
    >
      {children}
    </View>
  );
}

function EmptyPlate({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Cargar el logotipo de tu empresa"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ height: plateHeight }}
      className={`items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary bg-primary/5 active:bg-primary/15 ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon name="image-outline" size={36} color={colors['primary-strong']} />
      <Text className="font-sans-semibold text-lg text-primary-strong">Cargar logotipo</Text>
    </Pressable>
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
  online: boolean;
  canEdit: boolean;
  onSave: (logo: LogoFile | null) => Promise<string | null>;
  onSaved: (title: string) => void;
};

export function CompanyLogoCard({ path, online, canEdit, onSave, onSaved }: CompanyLogoCardProps) {
  const { loading, uri } = useLogoUri(path, online);
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  useFocusEffect(useCallback(() => () => setProblem(undefined), []));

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

  const offline = Boolean(path) && !online && !uri && !loading;
  const shown = pending ?? uri;
  const preview = shown ? (
    <Plate>
      <Image
        source={shown}
        contentFit="contain"
        style={logoFrame}
        accessibilityLabel="Logotipo de tu empresa"
      />
      {pending ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Guardando tu logotipo"
          className="absolute inset-0 flex-row items-center justify-center gap-2 rounded-xl bg-background/80"
        >
          <ActivityIndicator color={colors['primary-strong']} />
          <Text className="font-sans-semibold text-base text-primary-strong">Guardando…</Text>
        </View>
      ) : null}
    </Plate>
  ) : loading || (busy && !path) ? (
    <Plate>
      <ActivityIndicator color={colors.muted} accessibilityLabel="Cargando tu logotipo" />
    </Plate>
  ) : offline ? (
    <Plate>
      <View className="flex-row items-center gap-2">
        <Icon name="cloud-offline-outline" size={24} color={colors.muted} />
        <Text className="font-sans text-base text-muted">Sin conexión</Text>
      </View>
    </Plate>
  ) : (
    <EmptyPlate disabled={!canEdit || busy} onPress={pick} />
  );

  return (
    <View className="gap-5 rounded-2xl border border-border bg-background p-6">
      <SectionHeader
        title="Logotipo de tu empresa"
        description="Aparece en los reportes en PDF de todos los técnicos de tu empresa."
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
      {preview}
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
          message="Los próximos reportes en PDF de toda tu empresa se generarán sin logotipo hasta que se cargue uno nuevo."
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
