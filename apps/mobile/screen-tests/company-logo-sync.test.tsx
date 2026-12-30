import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SessionProvider, useSession } from '@/auth/session-provider';
import { cachedCompanyLogo } from '@/lib/company-logo-cache';

const mockCloud = { logoPath: 'company/logo-1.webp' };
const mockFiles = new Set<string>();

jest.unmock('@/auth/session-provider');
jest.mock('@/lib/use-online', () => ({ useOnline: () => true }));
jest.mock('@/lib/last-email', () => ({ writeLastEmail: jest.fn() }));
jest.mock('@/lib/profile-cache', () => ({
  readCachedProfile: () => null,
  writeCachedProfile: jest.fn(),
  clearCachedProfile: jest.fn(),
}));
jest.mock('@/notes/reminders', () => ({ useReminderOwner: jest.fn() }));
jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    name: string;
    constructor(directory: { uri: string }, name: string) {
      this.uri = `${directory.uri}/${name}`;
      this.name = name;
    }
    static async downloadFileAsync(_url: string, file: MockFile) {
      mockFiles.add(file.uri);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    moveSync(target: MockFile) {
      mockFiles.delete(this.uri);
      mockFiles.add(target.uri);
    }
  }
  class MockDirectory {
    uri: string;
    constructor(root: string, name: string) {
      this.uri = `${root}/${name}`;
    }
    create() {}
    list() {
      return [...mockFiles]
        .filter((uri) => uri.startsWith(`${this.uri}/`))
        .map((uri) => new MockFile(this, uri.slice(this.uri.length + 1)));
    }
  }
  return { Directory: MockDirectory, File: MockFile, Paths: { document: 'document' } };
});
jest.mock('@/lib/supabase', () => {
  const profile = () => ({
    full_name: 'Técnica Demo',
    role: 'technician',
    is_active: true,
    phone: null,
    state: null,
    city: null,
    signature_path: null,
    company: { id: 'company', logo_path: mockCloud.logoPath },
  });
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: async () => ({ data: profile(), error: null }),
  };
  return {
    supabase: {
      from: () => query,
      storage: {
        from: () => ({
          createSignedUrl: async (path: string) => ({ data: { signedUrl: path }, error: null }),
        }),
      },
      auth: {
        onAuthStateChange: (listener: (event: string, session: object) => void) => {
          listener('INITIAL_SESSION', { user: { id: 'technician' } });
          return { data: { subscription: { unsubscribe: jest.fn() } } };
        },
      },
    },
  };
});

function RefreshButton() {
  const { refreshProfile } = useSession();
  return <Text onPress={refreshProfile}>Refrescar</Text>;
}

test('replaces the saved logo when a colleague changes it', async () => {
  await render(
    <SessionProvider>
      <RefreshButton />
    </SessionProvider>,
  );
  await waitFor(() => expect(cachedCompanyLogo('company/logo-1.webp')).not.toBeNull());

  mockCloud.logoPath = 'company/logo-2.webp';
  await userEvent.press(screen.getByText('Refrescar'));

  await waitFor(() => expect(cachedCompanyLogo('company/logo-2.webp')).not.toBeNull());
  expect(cachedCompanyLogo('company/logo-1.webp')).toBeNull();
});
