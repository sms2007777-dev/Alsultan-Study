/**
 * قراءة كل الصفوف من الجداول الكبيرة.
 * واجهة البيانات ترجع 1000 صف كحد أقصى لكل طلب، لذا نجلب على دفعات
 * حتى لا تختفي سجلات الأيام السابقة من الإحصائيات والتقارير.
 */
export async function fetchAllRows<R extends { data: unknown; error: unknown }>(
  makeQuery: (from: number, to: number) => PromiseLike<R>,
  pageSize = 1000,
): Promise<{ data: NonNullable<R["data"]>; error: null }> {
  const all: unknown[] = [];
  for (let page = 0; ; page += 1) {
    const result = await makeQuery(page * pageSize, page * pageSize + pageSize - 1);
    if (result.error) throw result.error;
    const rows = (result.data ?? []) as unknown[];
    all.push(...rows);
    if (rows.length < pageSize || page > 50) break;
  }
  return { data: all as NonNullable<R["data"]>, error: null };
}
