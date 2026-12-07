export class SyncTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Sync request timed out after ${timeoutMs} ms`);
    this.name = 'SyncTimeoutError';
  }
}

export function isServerError(error: unknown): error is { code: string; message: string } {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  return typeof error.code === 'string' && /^(PGRST\d+|[0-9A-Z]{5})$/.test(error.code);
}

export function syncErrorToReport(error: unknown, label: string): Error | null {
  if (error instanceof SyncTimeoutError) return null;
  if (error instanceof Error) return error;
  if (isServerError(error)) return new Error(`${label} failed: ${error.code} ${error.message}`);
  return null;
}

export function isRejection(error: { code: string }) {
  return /^2[23]/.test(error.code) || error.code === '42501' || error.code === 'P0001';
}

const requestTimeoutMs = 15_000;
export const uploadTimeoutMs = 60_000;

export async function withTimeout<T>(
  request: (signal: AbortSignal) => PromiseLike<T>,
  timeoutMs = requestTimeoutMs,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new SyncTimeoutError(timeoutMs));
    }, timeoutMs);
  });
  try {
    return await Promise.race([request(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
