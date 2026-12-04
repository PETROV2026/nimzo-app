import { companyLogoBucket, companyLogoMinPixels, companyLogoProblem } from '@nimzo/shared';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { LogoFile } from '@/auth/session-provider';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { SectionHeader } from '@/components/section-header';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

type SignedLogo = { path: string; url: string | null } | null;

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

type CompanyLogoCardProps = {
  path: string | null;
  canEdit: boolean;
  onSave: (logo: LogoFile | null) => Promise<string | null>;
  onSaved: (title: string) => void;
};

export function CompanyLogoCard({ path, canEdit, onSave, onSaved }: CompanyLogoCardProps) {
  const { loading, url } = useLogoUrl(path);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [confirming, setConfirming] = useState(false);

  async function save(logo: LogoFile | null) {
    setBusy(true);
    setProblem(undefined);
    const error = await onSave(logo);
    setBusy(false);
    setConfirming(false);
    if (error) setProblem(error);
    else onSaved(logo ? 'Tu logo se guardó' : 'Tu logo se quitó');
  }

  async function pick() {
    setProblem(undefined);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images' }).catch(
      () => null,
    );
    if (!result) return setProblem('No se pudo abrir la galería. Intenta de nuevo.');
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    const type = asset.mimeType ?? '';
    const error = companyLogoProblem({
      type,
      bytes: asset.fileSize ?? new File(asset.uri).size,
      width: asset.width,
      height: asset.height,
    });
    if (error) return setProblem(error);
    await save({ uri: asset.uri, type });
  }

  return (
    <View className="gap-5 rounded-2xl border border-border bg-background p-6">
      <SectionHeader
        title="Logo de tu empresa"
        description="Aparece en el encabezado de tus reportes en PDF."
        action={
          <Button
            variant={path ? 'ghost' : 'primary'}
            icon="image-outline"
            label={path ? 'Cambiar' : 'Subir logo'}
            onPress={pick}
            loading={busy}
            disabled={!canEdit || busy}
          />
        }
      />
      <View className="h-32 w-64 items-center justify-center rounded-xl border border-dashed border-border-strong p-3">
        {loading ? (
          <ActivityIndicator color={colors.muted} />
        ) : url ? (
          <Image
            source={url}
            contentFit="contain"
            style={{ width: '100%', height: '100%' }}
            accessibilityLabel="Logo de tu empresa"
          />
        ) : (
          <Text className="text-center font-sans text-base text-muted">
            {path ? 'Se requiere conexión para mostrar tu logo.' : 'Aún no tienes logo.'}
          </Text>
        )}
      </View>
      {problem ? (
        <Text accessibilityRole="alert" className="font-sans text-base text-destructive">
          {problem}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-4">
        <Text className="flex-1 font-sans text-sm text-muted">
          PNG o WebP de hasta 512 KB y al menos {companyLogoMinPixels} px de su lado más largo.
        </Text>
        {path ? (
          <Button
            variant="ghost"
            icon="trash-outline"
            label="Quitar"
            onPress={() => setConfirming(true)}
            disabled={!canEdit || busy}
          />
        ) : null}
      </View>
      {confirming ? (
        <ConfirmDialog
          title="¿Quitar tu logo?"
          message="Tus próximos reportes en PDF saldrán sin logo hasta que subas otro."
          confirmLabel="Quitar logo"
          tone="destructive"
          loading={busy}
          onConfirm={() => save(null)}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </View>
  );
}
