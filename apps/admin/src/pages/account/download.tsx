import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { accountAccessError } from '@nimzo/shared';
import { useState, type FormEvent } from 'react';

import { Notice } from '@/components/notice';

import { createAccountClient, releaseDownloadUrl } from './account-client';
import { AccountLayout } from './account-layout';
import { AppDownload } from './app-download';
import { PasswordField } from './password-field';

export function DownloadPage() {
  const [client] = useState(createAccountClient);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<{ url: string | null } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Ingresa tu correo y tu contraseña.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const { data, error: signInError } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError || !data.user) {
      setSubmitting(false);
      setError(accountAccessError(signInError?.code));
      return;
    }
    const { data: profile } = await client
      .from('profiles')
      .select('is_active')
      .eq('id', data.user.id)
      .maybeSingle();
    if (!profile?.is_active) {
      await client.auth.signOut({ scope: 'local' });
      setSubmitting(false);
      setError(accountAccessError('inactive'));
      return;
    }
    const url = await releaseDownloadUrl(client);
    await client.auth.signOut({ scope: 'local' });
    setSubmitting(false);
    setDownload({ url });
  }

  if (download) {
    return (
      <AccountLayout title="Descarga Nimzo">
        <AppDownload url={download.url} />
      </AccountLayout>
    );
  }

  return (
    <AccountLayout
      title="Descarga Nimzo"
      description="Inicia sesión con la cuenta de tu suscripción para descargar la versión más reciente de la app."
    >
      <Stack component="form" noValidate onSubmit={handleSubmit} spacing={2.5}>
        {error ? <Notice severity="error">{error}</Notice> : null}
        <TextField
          id="email"
          label="Correo"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          fullWidth
          size="medium"
        />
        <PasswordField
          id="password"
          label="Contraseña"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={submitting}
          sx={{ minHeight: 56 }}
        >
          {submitting ? 'Verificando…' : 'Continuar'}
        </Button>
      </Stack>
    </AccountLayout>
  );
}
