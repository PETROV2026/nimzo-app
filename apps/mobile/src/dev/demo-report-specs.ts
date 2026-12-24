import type { FormDefinition } from '@nimzo/shared';

import { maxEmailAttempts, type ReportEmailStatus } from '../reports/report-email-rules.ts';
import { demoAnswers, demoPumpAnswers } from './demo-answers.ts';

type Values = Record<string, unknown>;

export type DemoSignatures = 'none' | 'technician' | 'both';

export type DemoReportSpec = {
  definition: FormDefinition;
  status: 'draft' | 'pending' | 'sent';
  answers: Values;
  hasTarget: boolean;
  signatures: DemoSignatures;
  editedAfterSigning: boolean;
  sendError: string | null;
  folio: number | null;
  email: { status: ReportEmailStatus; attempts: number } | null;
  minutesAgo: number;
};

const demoFolio = 900000;
const dayMinutes = 24 * 60;
const rejection = 'Ejemplo: el servidor rechazó el reporte porque el formato cambió de versión.';

const sentEmails: { status: ReportEmailStatus; attempts: number }[] = [
  { status: 'sent', attempts: 1 },
  { status: 'pending', attempts: 0 },
  { status: 'failed', attempts: maxEmailAttempts },
  { status: 'sending', attempts: 1 },
  { status: 'sent', attempts: 2 },
  { status: 'sent', attempts: 1 },
];

type DraftShape = Pick<DemoReportSpec, 'hasTarget' | 'signatures' | 'editedAfterSigning'> & {
  answers: 'none' | 'half' | 'all';
};

const draftShapes: DraftShape[] = [
  { answers: 'half', hasTarget: false, signatures: 'none', editedAfterSigning: false },
  { answers: 'none', hasTarget: true, signatures: 'none', editedAfterSigning: false },
  { answers: 'half', hasTarget: true, signatures: 'none', editedAfterSigning: false },
  { answers: 'all', hasTarget: true, signatures: 'none', editedAfterSigning: false },
  { answers: 'all', hasTarget: true, signatures: 'both', editedAfterSigning: false },
  { answers: 'all', hasTarget: true, signatures: 'both', editedAfterSigning: true },
  { answers: 'all', hasTarget: true, signatures: 'technician', editedAfterSigning: false },
  { answers: 'all', hasTarget: true, signatures: 'technician', editedAfterSigning: false },
];

function halfOf(answers: Values) {
  const entries = Object.entries(answers);
  return Object.fromEntries(entries.slice(0, Math.ceil(entries.length / 2)));
}

function base(
  definition: FormDefinition,
  answers: Values,
): Omit<DemoReportSpec, 'status' | 'minutesAgo'> {
  return {
    definition,
    answers,
    hasTarget: true,
    signatures: 'both',
    editedAfterSigning: false,
    sendError: null,
    folio: null,
    email: null,
  };
}

export function demoReportSpecs(definitions: FormDefinition[]): DemoReportSpec[] {
  const forms = definitions.filter((definition) => definition.code !== 'pump_performance_test');
  const pump = definitions.find((definition) => definition.code === 'pump_performance_test');
  const formAt = (index: number) => forms[index % forms.length] as FormDefinition;

  const drafts = draftShapes.map((shape, index): DemoReportSpec => {
    const definition = formAt(index);
    const complete = demoAnswers(definition);
    const answers =
      shape.answers === 'all' ? complete : shape.answers === 'half' ? halfOf(complete) : {};
    return {
      ...base(definition, answers),
      status: 'draft',
      hasTarget: shape.hasTarget,
      signatures: shape.signatures,
      editedAfterSigning: shape.editedAfterSigning,
      minutesAgo: index * 5,
    };
  });

  const readyVariants = [
    ...(pump
      ? [
          { definition: pump, answers: demoAnswers(pump) },
          { definition: pump, answers: { ...demoAnswers(pump), ...demoPumpAnswers(false) } },
        ]
      : []),
    ...forms.map((definition) => ({ definition, answers: demoAnswers(definition) })),
  ];

  const pending = readyVariants.map(({ definition, answers }, index): DemoReportSpec => ({
    ...base(definition, answers),
    status: 'pending',
    minutesAgo: 60 + index,
  }));

  const rejected: DemoReportSpec = {
    ...base(formAt(drafts.length), demoAnswers(formAt(drafts.length))),
    status: 'pending',
    sendError: rejection,
    minutesAgo: 59,
  };

  const sent = readyVariants
    .slice(0, sentEmails.length)
    .map(({ definition, answers }, index): DemoReportSpec => ({
      ...base(definition, answers),
      status: 'sent',
      folio: demoFolio + sentEmails.length - index,
      email: sentEmails[index] ?? null,
      minutesAgo: (index + 1) * dayMinutes,
    }));

  return [...drafts, rejected, ...pending, ...sent];
}
