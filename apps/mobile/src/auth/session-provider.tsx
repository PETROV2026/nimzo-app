import {
  companyLogoBucket,
  mexicanStateSchema,
  signatureBucket,
  signatureMaxBytes,
  supportEmail,
  type MexicanState,
  type UserRole,
} from '@nimzo/shared';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { File } from 'expo-file-system';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { cacheCompanyLogo, clearCompanyLogo } from '@/lib/company-logo-cache';
import { writeLastEmail } from '@/lib/last-email';
import { clearCachedProfile, readCachedProfile, writeCachedProfile } from '@/lib/profile-cache';
import { cacheProfileSignature, clearProfileSignature } from '@/lib/profile-signature';
import { supabase } from '@/lib/supabase';
import { useOnline } from '@/lib/use-online';
import { useReminderOwner } from '@/notes/reminders';

export type Profile = {
  fullName: string;
  role: UserRole;
  phone: string | null;
  state: MexicanState | null;
  city: string | null;
  signaturePath: string | null;
  companyId: string | null;
  logoPath: string | null;
};

export type LogoFile = { uri: string; type: string };
type ProfileChanges = Pick<Profile, 'fullName' | 'phone' | 'state' | 'city'>;

type AuthStatus =
  | { status: 'initializing' }
  | { status: 'signed-out' }
  | { status: 'checking' }
  | { status: 'signed-in'; session: Session; profile: Profile | null };

type SessionContextValue = AuthStatus & {
  accessError: string | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  updateProfile: (changes: ProfileChanges) => Promise<string | null>;
  saveSignature: (png: Uint8Array) => Promise<string | null>;
  saveLogo: (logo: LogoFile | null) => Promise<string | null>;
  refreshProfile: () => void;
};

const mobileRoles: readonly UserRole[] = ['technician'];

const noAccessMessage =
  'Tu cuenta no tiene acceso a la app. Si eres administrador, entra desde el panel web.';
const profileMissingMessage = 'No se pudo cargar tu perfil. Revisa tu conexión e intenta de nuevo.';
const logoErrorMessage = 'No fue posible guardar el logotipo. Inténtalo de nuevo.';

const SessionContext = createContext<SessionContextValue | null>(null);

async function fetchMobileProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(
      'full_name, role, is_active, phone, state, city, signature_path, company:companies(id, logo_path)',
    )
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.is_active || !mobileRoles.includes(data.role)) return null;
  return {
    fullName: data.full_name,
    role: data.role,
    phone: data.phone,
    state: mexicanStateSchema.nullable().catch(null).parse(data.state),
    city: data.city,
    signaturePath: data.signature_path,
    companyId: data.company?.id ?? null,
    logoPath: data.company?.logo_path ?? null,
  };
}

function cachedProfile(userId: string): Profile | null {
  const cached = readCachedProfile<Profile>(userId);
  return cached && typeof cached.fullName === 'string' && mobileRoles.includes(cached.role)
    ? { ...cached, companyId: cached.companyId ?? null, logoPath: cached.logoPath ?? null }
    : null;
}

async function removeOtherFiles(bucket: string, folder: string, keepPath: string | null) {
  const storage = supabase.storage.from(bucket);
  const { data: files, error } = await storage.list(folder);
  if (error) {
    console.warn('Could not list previous files.', error);
    return;
  }
  const oldPaths = files
    .map((file) => `${folder}/${file.name}`)
    .filter((filePath) => filePath !== keepPath);
  if (oldPaths.length === 0) return;
  const { error: removeError } = await storage.remove(oldPaths);
  if (removeError) console.warn('Could not remove previous files.', removeError);
}

function timestampedPath(folder: string, name: string, extension: string) {
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  return `${folder}/${name}-${date}.${extension}`;
}

const signInTimeoutMs = 20000;

const slowConnectionMessage = 'La conexión está muy lenta. Intenta de nuevo.';

function signInErrorMessage(error: { code?: string; name: string; status?: number }) {
  if (error.code === 'invalid_credentials') {
    return 'El correo o la contraseña no son correctos.';
  }
  if (error.code === 'user_banned') {
    return `Tu cuenta está desactivada. Escribe al soporte de Nimzo: ${supportEmail}.`;
  }
  if (error.code === 'over_request_rate_limit' || error.status === 429) {
    return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  }
  if (isAuthRetryableFetchError(error)) {
    return 'No se pudo conectar con el servidor. Revisa tu conexión a internet.';
  }
  return 'No se pudo iniciar sesión. Intenta de nuevo.';
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const online = useOnline();
  const refreshProfile = useCallback(() => setRefreshKey((previous) => previous + 1), []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshProfile();
    });
    return () => subscription.remove();
  }, [refreshProfile]);

  const userId = session?.user.id ?? null;
  useReminderOwner(session === undefined ? undefined : userId);
  const checked = userId !== null && checkedUserId === userId && profile !== undefined;
  const cached = userId && !checked ? cachedProfile(userId) : null;
  const currentProfile = checked ? (profile ?? null) : cached;

  useEffect(() => {
    if (!userId || !online) return;
    let cancelled = false;

    fetchMobileProfile(userId)
      .then(async (nextProfile) => {
        if (cancelled) return;
        if (!nextProfile) {
          clearCachedProfile(userId);
          clearProfileSignature();
          clearCompanyLogo();
          setAccessError(noAccessMessage);
          await supabase.auth.signOut();
          return;
        }
        writeCachedProfile(userId, nextProfile);
        setProfile(nextProfile);
        setCheckedUserId(userId);
      })
      .catch(() => {
        if (cancelled) return;
        setProfile((previous) => previous ?? cachedProfile(userId));
        setCheckedUserId(userId);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, online, refreshKey]);

  const profileSignaturePath = currentProfile?.signaturePath ?? null;
  useEffect(() => {
    if (!profileSignaturePath || !online) return;
    cacheProfileSignature(profileSignaturePath).catch((error) =>
      console.warn('Could not cache the profile signature.', error),
    );
  }, [profileSignaturePath, online]);

  const companyLogoPath = currentProfile?.logoPath ?? null;
  useEffect(() => {
    if (!companyLogoPath || !online) return;
    cacheCompanyLogo(companyLogoPath).catch((error) =>
      console.warn('Could not cache the company logo.', error),
    );
  }, [companyLogoPath, online]);

  async function signIn(email: string, password: string) {
    setAccessError(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), signInTimeoutMs);
    });
    const result = await Promise.race([
      supabase.auth.signInWithPassword({ email, password }),
      timeout,
    ]);
    clearTimeout(timer);
    if (result === 'timeout') return slowConnectionMessage;
    if (result.error) return signInErrorMessage(result.error);
    writeLastEmail(email);
    return null;
  }

  async function signOut() {
    clearProfileSignature();
    clearCompanyLogo();
    if (userId) clearCachedProfile(userId);
    setAccessError(null);
    setProfile(undefined);
    setCheckedUserId(null);
    await supabase.auth.signOut();
  }

  async function updateProfile({ fullName, ...changes }: ProfileChanges) {
    if (!userId || !currentProfile) return profileMissingMessage;
    const { data, error } = await supabase
      .from('profiles')
      .update({ full_name: fullName, ...changes })
      .eq('id', userId)
      .select('full_name, phone, state, city')
      .single();
    if (error) return 'No se pudieron guardar los cambios. Intenta de nuevo.';
    keepProfile({
      ...currentProfile,
      fullName: data.full_name,
      phone: data.phone,
      state: mexicanStateSchema.nullable().catch(null).parse(data.state),
      city: data.city,
    });
    return null;
  }

  async function saveSignature(png: Uint8Array) {
    if (!userId || !currentProfile) return profileMissingMessage;
    if (png.byteLength > signatureMaxBytes) {
      return 'La firma es demasiado grande. Bórrala y vuelve a firmar.';
    }
    const signatures = supabase.storage.from(signatureBucket);
    const path = timestampedPath(userId, 'signature', 'png');
    const { error: uploadError } = await signatures.upload(path, png, { contentType: 'image/png' });
    if (uploadError) return 'No se pudo guardar la firma. Intenta de nuevo.';
    const { error } = await supabase
      .from('profiles')
      .update({ signature_path: path })
      .eq('id', userId)
      .select('id')
      .single();

    if (error) {
      if (error.code === 'PGRST116') await signatures.remove([path]);
      return 'No se pudo guardar la firma. Intenta de nuevo.';
    }
    keepProfile({ ...currentProfile, signaturePath: path });
    void removeOtherFiles(signatureBucket, userId, path);
    return null;
  }

  async function saveLogo(logo: LogoFile | null) {
    if (!currentProfile?.companyId) return profileMissingMessage;
    const { companyId } = currentProfile;
    const logos = supabase.storage.from(companyLogoBucket);
    const path = logo
      ? timestampedPath(companyId, 'logo', logo.type === 'image/webp' ? 'webp' : 'png')
      : null;
    if (logo && path) {
      const { error } = await logos.upload(path, await new File(logo.uri).bytes(), {
        contentType: logo.type,
      });
      if (error) return logoErrorMessage;
    }
    const { error } = await supabase
      .from('companies')
      .update({ logo_path: path })
      .eq('id', companyId)
      .select('id')
      .single();
    if (error) {
      if (path) await logos.remove([path]);
      return logoErrorMessage;
    }
    keepProfile({ ...currentProfile, logoPath: path });
    void removeOtherFiles(companyLogoBucket, companyId, path);
    return null;
  }

  function keepProfile(nextProfile: Profile) {
    if (!userId) return;
    writeCachedProfile(userId, nextProfile);
    setProfile(nextProfile);
    setCheckedUserId(userId);
    refreshProfile();
  }

  let authStatus: AuthStatus;
  if (session === undefined) {
    authStatus = { status: 'initializing' };
  } else if (session === null) {
    authStatus = { status: 'signed-out' };
  } else if (checked || cached || !online) {
    authStatus = { status: 'signed-in', session, profile: currentProfile };
  } else {
    authStatus = { status: 'checking' };
  }

  return (
    <SessionContext
      value={{
        ...authStatus,
        accessError,
        signIn,
        signOut,
        updateProfile,
        saveSignature,
        saveLogo,
        refreshProfile,
      }}
    >
      {children}
    </SessionContext>
  );
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside SessionProvider.');
  }
  return value;
}
