import type { CheckStatus, CheckValue } from '../../../../packages/shared/src/field-values.ts';
import { toNumber } from './to-number.ts';

export function checkAnswer(
  status: CheckStatus | undefined,
  text: string,
  decimal: boolean,
): CheckValue | undefined {
  if (!status) return undefined;
  if (status === 'na') return { status };
  const value = toNumber(text, decimal);
  return value === undefined ? { status } : { status, value };
}
