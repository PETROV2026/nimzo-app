import { screen, userEvent } from '@testing-library/react-native';
import { Tabs } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import ServicesScreen from '@/app/(tabs)/services';
import { completeAnswers, resetReports, seedReport } from './reports';

jest.mock('@/lib/monitoring', () => ({ reportError: jest.fn() }));
jest.mock('@/reports/report-pdf', () => ({ ReportPdfError: Error, shareReportPdf: jest.fn() }));
jest.mock('@/components/service-forms/form-icon', () => ({ FormIcon: () => null }));

const user = userEvent.setup();
const searchButton = 'Buscar reporte';

async function openServices() {
  await renderRouter({
    _layout: () => (
      <Tabs>
        <Tabs.Screen name="index" />
      </Tabs>
    ),
    index: ServicesScreen,
  });
}

async function openTab(name: string) {
  await user.press(screen.getByText(name));
}

beforeEach(resetReports);

test('lists a draft that only waits for the supervisor signature as pending', async () => {
  seedReport({ answers: completeAnswers, technicianSigned: true });
  await openServices();

  await openTab('Pendientes');
  expect(screen.getByText('Falta firma del supervisor/cliente')).toBeOnTheScreen();
  await openTab('Activos');
  expect(screen.getByText('No tienes reportes activos')).toBeOnTheScreen();
});

test('keeps a draft with missing fields as active', async () => {
  seedReport({ technicianSigned: true });
  await openServices();

  await openTab('Activos');
  expect(screen.getByText('Faltan 2 campos')).toBeOnTheScreen();
  await openTab('Pendientes');
  expect(screen.getByText('No tienes reportes pendientes')).toBeOnTheScreen();
});

test('shows the search button only in the tabs that have reports', async () => {
  seedReport({ answers: completeAnswers, signed: true, status: 'pending' });
  await openServices();

  await openTab('Activos');
  expect(screen.queryByLabelText(searchButton)).not.toBeOnTheScreen();
  await openTab('Pendientes');
  expect(screen.getByLabelText(searchButton)).toBeOnTheScreen();
  await openTab('Historial');
  expect(screen.queryByLabelText(searchButton)).not.toBeOnTheScreen();
});
