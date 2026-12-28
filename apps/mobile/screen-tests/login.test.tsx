import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import LoginScreen from '@/app/login';

jest.mock('@/lib/last-email', () => ({ readLastEmail: () => '' }));

test('marks login fields for Android password autofill', async () => {
  await renderRouter({ index: LoginScreen });

  expect(screen.getByLabelText('Correo electrónico')).toHaveProp('importantForAutofill', 'yes');
  expect(screen.getByLabelText('Contraseña')).toHaveProp('importantForAutofill', 'yes');
  expect(screen.getByLabelText('Contraseña')).toHaveProp('autoComplete', 'current-password');
});
