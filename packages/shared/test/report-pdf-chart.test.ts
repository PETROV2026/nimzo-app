import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formDefinitionFor } from '../src/form-registry.ts';
import type { FormValues } from '../src/form-values.ts';
import { reportPdfHtml } from '../src/report-pdf.ts';

const found = formDefinitionFor('pump_performance_test');
if (!found) throw new Error('Falta el formato pump_performance_test');
const definition = found;

const plate = { rated_flow: 500, rated_pressure: 100, rated_speed: 1760 };
const run = (flow: number, speed: number, discharge: number, suction: number) => ({
  flow_gpm: flow,
  speed,
  discharge_pressure: discharge,
  suction_pressure: suction,
});

function pdf(answers: FormValues) {
  return reportPdfHtml({
    definition,
    answers,
    folio: '000123',
    formName: 'Prueba de desempeño',
    formSubtitle: null,
    sentAt: '2026-12-03T10:00:00Z',
    signedAt: '2026-12-03T10:00:00Z',
    snapshot: {},
    technician: { name: 'Técnico', phone: null, email: null },
    supervisorName: 'Supervisor',
    images: { logo: null, supervisorSignature: null, technicianSignature: null, photos: {} },
  });
}

test('the pump performance pdf draws the chart, its four series and the verdict', () => {
  const html = pdf({
    ...plate,
    performance_runs: {
      run_1: run(0, 1782, 136, 6),
      run_2: run(500, 1770, 104, 4),
      run_3: run(750, 1765, 73, 3),
    },
  });
  assert.match(html, /<svg[^>]*aria-label="Curva de desempeño/);
  assert.equal(html.match(/stroke-width="2\.5"/g)?.length, 4);
  for (const label of [
    'Desempeño en prueba',
    'Ajuste de velocidad',
    'Datos de fábrica',
    'Aceptación NFPA 25 (−5 %)',
  ]) {
    assert.ok(html.includes(label), label);
  }
  assert.ok(html.includes('Desempeño 3'));
  assert.ok(html.includes('Aceptable'));
});

test('a run under 95 % of the factory curve is marked and the verdict is not acceptable', () => {
  const html = pdf({ ...plate, performance_runs: { run_1: run(750, 1765, 60, 3) } });
  assert.ok(html.includes('No cumple'));
  assert.ok(html.includes('No aceptable'));
});

test('without plate data or runs there is no chart', () => {
  assert.ok(!pdf({}).includes('<svg'));
});
