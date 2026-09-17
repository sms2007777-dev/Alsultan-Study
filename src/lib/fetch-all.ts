/**
 * قراءة كل الصفوف من الجداول الكبيرة.
 * واجهة البيانات ترجع 1000 صف كحد أقصى لكل طلب، لذا نجلب على دفعات
 * حتى لا تختفي سجلات الأيام السابقة من الإحصائيات والتقارير.
 */
export async function fetchAllRows<T>(
  makeQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 1000,
): Promise<{ data: T[]; error: null }> {
  const all: T[] = [];
  for (let page = 0; ; page += 1) {
    const result = await makeQuery(page * pageSize, page * pageSize + pageSize - 1);
    if (result.error) throw result.error;
    const rows = result.data ?? [];
    all.push(...rows);
    if (rows.length < pageSize || page > 50) break;
  }
  return { data: all, error: null };
}
