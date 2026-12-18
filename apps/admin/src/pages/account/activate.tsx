import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { accountAccessError, passwordProblem, supportEmail } from '@nimzo/shared';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

import { Notice } from '@/components/notice';

import { createAccountClient, releaseDownloadUrl } from './account-client';
import { AccountLayout } from './account-layout';
import { AppDownload } from './app-download';
import { PasswordField } from './password-field';

export function ActivatePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [client] = useState(createAccountClient);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<{ url: string | null } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem) {
      setError(`${problem}.`);
      return;
    }
    if (password !== confirmation) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const { data } = await client.auth.getSession();
    if (!data.session) {
      const { error: verifyError } = await client.auth.verifyOtp({
        type: 'recovery',
        token_hash: token,
      });
      if (verifyError) {
        setSubmitting(false);
        setError(accountAccessError(verifyError.code));
        return;
      }
    }
    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) {
      setSubmitting(false);
      setError(accountAccessError(updateError.code));
      return;
    }
    const url = await releaseDownloadUrl(client);
    await client.auth.signOut({ scope: 'local' });
    setSubmitting(false);
    setDownload({ url });
  }

  if (!token) {
    return (
      <AccountLayout title="Falta el enlace de activación">
        <Notice severity="warning">
          Abre esta página desde el botón del correo que te enviamos al pagar tu suscripción. Si no
          lo encuentras, escríbenos a {supportEmail}.
        </Notice>
      </AccountLayout>
    );
  }

  if (download) {
    return (
      <AccountLayout
        title="Tu cuenta está lista"
        description="Ya puedes iniciar sesión en la app con tu correo y la contraseña que creaste."
      >
        <AppDownload url={download.url} />
      </AccountLayout>
    );
  }

  return (
    <AccountLayout
      title="Crea tu contraseña"
      description="La usarás para iniciar sesión en la app Nimzo junto con tu correo."
    >
      <Stack component="form" noValidate onSubmit={handleSubmit} spacing={2.5}>
        {error ? <Notice severity="error">{error}</Notice> : null}
        <PasswordField
          id="new-password"
          label="Contraseña nueva"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          helperText="De 8 a 72 caracteres, con mayúsculas, minúsculas y números."
        />
        <PasswordField
          id="confirm-password"
          label="Repite la contraseña"
          value={confirmation}
          onChange={setConfirmation}
          autoComplete="new-password"
        />
        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={submitting}
          sx={{ minHeight: 56 }}
        >
          {submitting ? 'Activando…' : 'Activar mi cuenta'}
        </Button>
      </Stack>
    </AccountLayout>
  );
}
