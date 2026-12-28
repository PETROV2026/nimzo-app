import { screen, userEvent } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter, testRouter } from 'expo-router/testing-library';
import FillFormScreen from '@/app/forms/[code]';
import { comments, completeAnswers, resetReports, savedReport, seedReport } from './reports';

jest.mock('@/reports/photo-cleanup', () => ({ useOpenForm: () => undefined }));
jest.mock('@/reports/send-report', () => ({ sendReport: jest.fn() }));
jest.mock('@/forms/observation-history-panel', () => {
  const history = { visits: [] };
  return { useObservationHistory: () => history, ObservationHistoryList: () => null };
});
jest.mock('@/forms/signature-files', () => ({
  saveSignaturePng: () => 'file:///new-signature.png',
  copyProfileSignature: () => null,
}));
jest.mock('@/lib/signature-ink', () => ({
  useSignatureInk: () => ({ ink: {}, readable: true, clear: () => undefined }),
  renderSignaturePng: () => new Uint8Array(1),
  signatureHint: () => '',
}));
jest.mock('@/components/signature-canvas', () => ({
  ...jest.requireActual('@/components/signature-canvas'),
  SignatureCanvas: () => null,
}));

const user = userEvent.setup();
const editedNotice = 'Este reporte se modificó después de que firmó el supervisor/cliente.';
const supervisorName = 'Nombre del supervisor/cliente que revisó el servicio';
const clearSignature = 'Borrar firma y empezar de nuevo';

async function openReport() {
  await renderRouter({
    _layout: () => <Stack />,
    index: () => null,
    'forms/[code]': FillFormScreen,
  });
  await testRouter.push('/forms/observations_report?report=report');
}

async function press(name: string) {
  await user.press(screen.getByRole('button', { name }));
}

async function openSection(title: string) {
  await user.press(screen.getByText(title));
}

async function replaceText(input: ReturnType<typeof screen.getByLabelText>, text: string) {
  await user.clear(input);
  await user.type(input, text);
}

async function editComments() {
  await openSection('Comentarios');
  await replaceText(screen.getByDisplayValue(comments), 'Se cambió la válvula');
}

beforeEach(resetReports);

describe('filling and finishing', () => {
  test('marks what is missing and keeps the draft', async () => {
    seedReport();
    await openReport();
    await press('Enviar');

    expect(screen.getByText('Faltan 3 campos obligatorios, marcados en rojo.')).toBeOnTheScreen();
    await openSection('Firmas');
    expect(screen.getByText('Ingresa el nombre del supervisor/cliente.')).toBeOnTheScreen();
    expect(savedReport()?.status).toBe('draft');
  });

  test('moves a complete and signed report to pending', async () => {
    seedReport({ answers: completeAnswers });
    await openReport();
    await openSection('Firmas');
    await user.type(screen.getByLabelText(supervisorName), 'Ana López');
    await user.press(screen.getAllByRole('button', { name: 'Listo' })[0]);
    await press('Listo');
    await press('Enviar');

    expect(savedReport()).toMatchObject({ status: 'pending', signaturesLocked: true });
    expect(screen).toHavePathname('/');
  });
});

describe('signatures', () => {
  test('can be cleared before finishing', async () => {
    seedReport({ answers: completeAnswers, signed: true });
    await openReport();
    await openSection('Firmas');

    expect(screen.getAllByLabelText(clearSignature)).toHaveLength(2);
  });

  test('stay fixed after finishing, but the supervisor name can be corrected', async () => {
    seedReport({ answers: completeAnswers, signed: true, status: 'pending' });
    await openReport();
    await press('Reabrir');
    await user.press(screen.getAllByRole('button', { name: 'Reabrir' }).at(-1)!);
    await openSection('Firmas');

    expect(screen.queryByLabelText(clearSignature)).not.toBeOnTheScreen();
    await replaceText(screen.getByLabelText(supervisorName), 'Ana Ruiz');
    expect(savedReport()?.signatures).toEqual({
      supervisorName: 'Ana Ruiz',
      supervisorSignature: 'file:///supervisor.png',
      technicianSignature: 'file:///technician.png',
    });
  });
});

describe('editing after signing', () => {
  test('shows the notice until the supervisor signs again', async () => {
    seedReport({ answers: completeAnswers, signed: true });
    await openReport();
    expect(screen.queryByText(editedNotice)).not.toBeOnTheScreen();

    await editComments();
    expect(screen.getByText(editedNotice)).toBeOnTheScreen();
    expect(savedReport()?.editedAfterSigning).toBe(true);

    await openSection('Firmas');
    await user.press(screen.getAllByLabelText(clearSignature)[0]);
    await press('Listo');
    expect(screen.queryByText(editedNotice)).not.toBeOnTheScreen();
    expect(savedReport()?.editedAfterSigning).toBe(false);
  });
});
