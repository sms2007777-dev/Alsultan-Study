export const RECORD_PAGE_SIZE = 30;

export function tablePage<T>(records: readonly T[], requestedPage: number) {
  const count = Math.max(1, Math.ceil(records.length / RECORD_PAGE_SIZE));
  const page = Math.min(count, Math.max(1, Math.floor(requestedPage) || 1));
  const start = (page - 1) * RECORD_PAGE_SIZE;
  return { page, count, start, rows: records.slice(start, start + RECORD_PAGE_SIZE) };
}
