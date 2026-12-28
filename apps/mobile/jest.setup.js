/* global jest */
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('expo-sqlite', () => require('./screen-tests/mocks/expo-sqlite'));
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));
jest.mock('@shopify/react-native-skia', () => ({ Canvas: () => null, Path: () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/use-online', () => ({ useOnline: () => false }));
jest.mock('@/lib/save-photo', () => ({ deletePhoto: () => undefined }));
jest.mock('@/forms/pump-chart-view', () => ({ PumpPerformanceChart: () => null }));
jest.mock('@/auth/session-provider', () => {
  const session = { status: 'signed-in', session: { user: { id: 'technician' } }, profile: null };
  return { useSession: () => session };
});
