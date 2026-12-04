export const showAfterMs = 400;
export const minVisibleMs = 600;
export const slowAfterMs = 8000;

export function hideDelay(shownAt: number | null, now: number) {
  if (shownAt === null) return 0;
  return Math.max(0, minVisibleMs - (now - shownAt));
}
