import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { CompanyLogoCard } from '@/components/company-logo-card';
import { cachedCompanyLogo } from '@/lib/company-logo-cache';

jest.mock('@/lib/company-logo-image', () => ({ prepareCompanyLogo: jest.fn() }));
jest.mock('@/lib/company-logo-cache', () => ({
  cacheCompanyLogo: () => Promise.reject(new Error('offline')),
  cachedCompanyLogo: jest.fn(),
}));

const logoOnDevice = jest.mocked(cachedCompanyLogo);

async function openLogoCard() {
  await renderRouter({
    index: () => (
      <CompanyLogoCard
        path="company/logo.webp"
        online={false}
        canEdit={false}
        onSave={jest.fn()}
        onSaved={jest.fn()}
      />
    ),
  });
}

test('shows the company logo saved on the device without a connection', async () => {
  logoOnDevice.mockReturnValue({ uri: 'file:///logo.webp' } as ReturnType<
    typeof cachedCompanyLogo
  >);
  await openLogoCard();

  expect(await screen.findByLabelText('Logotipo de tu empresa')).toBeOnTheScreen();
});

test('says there is no connection when the logo is not on the device', async () => {
  logoOnDevice.mockReturnValue(null);
  await openLogoCard();

  expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
});
