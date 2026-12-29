/** Names are primary; repeated records for a student remain newest first. */
export function sortAbsenceNames<T>(
  rows: readonly T[],
  nameOf: (row: T) => string,
  dateOf: (row: T) => string,
): T[] {
  return [...rows].sort(
    (a, b) => nameOf(a).localeCompare(nameOf(b), "ar") || dateOf(b).localeCompare(dateOf(a)),
  );
}
