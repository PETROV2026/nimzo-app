import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export const signedUrlSeconds = 300;

type Signed = { key: string; urls: (string | null)[] } | null;

export function useSignedUrls(bucket: string, paths: string[]) {
  const key = paths.join('|');
  const [signed, setSigned] = useState<Signed>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const list = key.split('|');
    void supabase.storage
      .from(bucket)
      .createSignedUrls(list, signedUrlSeconds)
      .then(({ data }) => {
        if (cancelled) return;
        setSigned({
          key,
          urls: list.map((path) => data?.find((item) => item.path === path)?.signedUrl ?? null),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [bucket, key]);

  return {
    loading: Boolean(key) && signed?.key !== key,
    urls: signed?.key === key ? signed.urls : [],
  };
}
