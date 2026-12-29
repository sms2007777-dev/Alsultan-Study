/** Stop counts by entry time, so backdated records entered after stopping cannot add points. */
export function beforeMotivationPause(
  recordedAt: string | null | undefined,
  pausedAt: string | null | undefined,
) {
  if (!pausedAt) return true;
  if (!recordedAt) return false;
  return new Date(recordedAt).getTime() < new Date(pausedAt).getTime();
}
