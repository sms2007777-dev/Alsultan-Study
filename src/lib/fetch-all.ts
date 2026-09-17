/**
 * قراءة كل الصفوف من الجداول الكبيرة.
 * واجهة البيانات ترجع 1000 صف كحد أقصى لكل طلب، لذا نجلب على دفعات
 * حتى لا تختفي سجلات الأيام السابقة من الإحصائيات والتقارير.
 */
type PageResult<T> = { data: T[] | null; error: { message: string } | null };

export async function fetchAllRows<T>(
  makeQuery: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000,
): Promise<{ data: T[]; error: null }> {
  const all: T[] = [];
  for (let page = 0; ; page += 1) {
    const { data, error } = await makeQuery(page * pageSize, page * pageSize + pageSize - 1);
    if (error) throw error;
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize || page > 50) break;
  }
  return { data: all, error: null };
}
