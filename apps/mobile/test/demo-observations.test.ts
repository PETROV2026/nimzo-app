import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { formDefinitionSchema } from '../../../packages/shared/src/form-definition.ts';
import { demoAnswers } from '../src/dev/demo-answers.ts';
import { withDemoQuestionObservations } from '../src/dev/demo-observation-answers.ts';
import { visibleValues } from '../../../packages/shared/src/form-values.ts';

const formsDir = path.resolve(import.meta.dirname, '../../../packages/shared/formatos');

function load(code: string) {
  return formDefinitionSchema.parse(
    JSON.parse(readFileSync(path.join(formsDir, `${code}.json`), 'utf8')),
  );
}

const notes = [
  { observation: 'Primera (prueba)', classification: 'critical_deficiency' },
  { observation: 'Segunda (prueba)', classification: 'noncritical_deficiency' },
] as const;

test('demo observations survive saving on a form with top-level checks', () => {
  const definition = load('fire_alarm_monthly');
  const values = withDemoQuestionObservations(definition, demoAnswers(definition), notes);
  const saved = visibleValues(definition, values);
  const entries = saved.question_observations as { question: string; observation: string }[];
  assert.equal(entries.length, 2);
  assert.deepEqual(
    entries.map((entry) => entry.observation),
    ['Primera (prueba)', 'Segunda (prueba)'],
  );
  assert.equal(new Set(entries.map((entry) => entry.question)).size, 2);
});

test('demo observations survive saving on a per-equipment form', () => {
  const definition = load('hydrant_test');
  const values = withDemoQuestionObservations(definition, demoAnswers(definition), notes);
  const entries = visibleValues(definition, values).question_observations as {
    question: string;
  }[];
  assert.equal(entries.length, 2);
  assert.ok(entries.every((entry) => entry.question.includes(':')));
});

test('an observeOn question fails with no', () => {
  const definition = load('diesel_pump_annual');
  const values = withDemoQuestionObservations(definition, demoAnswers(definition), notes);
  const entries = visibleValues(definition, values).question_observations as {
    question: string;
  }[];
  assert.equal(entries[0].question, 'pump_approved');
  assert.equal(values.pump_approved, 'no');
});

test('a form without question observations is left unchanged', () => {
  const definition = load('quote_request');
  const answers = demoAnswers(definition);
  assert.deepEqual(withDemoQuestionObservations(definition, answers, notes), answers);
});
