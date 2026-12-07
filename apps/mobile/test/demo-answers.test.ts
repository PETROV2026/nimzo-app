import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { formDefinitionSchema } from '../../../packages/shared/src/form-definition.ts';

import { demoAnswers, demoPumpAnswers } from '../src/dev/demo-answers.ts';
import { pumpChartData } from '../../../packages/shared/src/pump-chart.ts';
import { missingRequired, visibleValues } from '../../../packages/shared/src/form-values.ts';

const folder = path.resolve(import.meta.dirname, '../../../packages/shared/formatos');

for (const file of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
  test(`demo answers complete every required field of ${file}`, () => {
    const definition = formDefinitionSchema.parse(
      JSON.parse(readFileSync(path.join(folder, file), 'utf8')),
    );
    const answers = visibleValues(definition, demoAnswers(definition));
    assert.deepEqual(missingRequired(definition, answers), []);
  });
}

test('demo answers are clearly fake', () => {
  const definition = formDefinitionSchema.parse(
    JSON.parse(readFileSync(path.join(folder, 'work_order.json'), 'utf8')),
  );
  assert.match(String(demoAnswers(definition).comments), /prueba/i);
});

const pumpForm = formDefinitionSchema.parse(
  JSON.parse(readFileSync(path.join(folder, 'pump_performance_test.json'), 'utf8')),
);

test('the demo pump test has plate data and a reading at every test point', () => {
  const data = pumpChartData(demoAnswers(pumpForm));
  assert.deepEqual(
    data?.runs.map((run) => run.label),
    ['0 %', '50 %', '100 %', '125 %', '150 %'],
  );
  assert.equal(data?.verdict, 'acceptable');
});

test('the failing demo pump test has a point under the minimum and says so', () => {
  const answers = { ...demoAnswers(pumpForm), ...demoPumpAnswers(false) };
  const data = pumpChartData(answers);
  assert.equal(data?.verdict, 'not_acceptable');
  assert.ok(data?.runs.some((run) => run.passed === false));
  assert.equal(answers.chart_result, 'not_acceptable');
  assert.equal(answers.nfpa_result, 'not_acceptable');
});
