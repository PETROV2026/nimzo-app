import { appRelease, type Database } from '@nimzo/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type AccountClient = SupabaseClient<Database>;

const SIGNED_URL_SECONDS = 600;

export function createAccountClient(): AccountClient {
  return createClient<Database>(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'nimzo-account',
      },
    },
  );
}

export async function releaseDownloadUrl(client: AccountClient) {
  const { data, error } = await client.storage
    .from(appRelease.bucket)
    .createSignedUrl(appRelease.path, SIGNED_URL_SECONDS, { download: appRelease.fileName });
  return error ? null : data.signedUrl;
}
