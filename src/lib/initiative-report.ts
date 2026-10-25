import type { Letterhead } from "@/lib/letterhead";
import type { ImpactSummary } from "@/lib/teacher-impact";
import { impactCategories } from "@/lib/teacher-impact";
import { donutSvg } from "@/lib/initiative-metrics";

export type InitiativeReportMetric = { dBefore?: number; dAfter?: number; recordMode?: boolean; key: string; label: string; before: number; after: number; rb: number; ra: number; diff: number; imp: number; status: "improved" | "declined" | "flat" | "unknown" };
export type InitiativeReportDay = { date: string; wd: number; absenceCount: number; absence: number; positive: number; late?: number; tanafas?: number; teacherEntries?: number };
export type InitiativeReportInput = {
  title: string; domain: string; scope: string; description: string | null; evalStart: string;
  results: { impact?: { before: ImpactSummary; after: ImpactSummary; teachers: number } | undefined; violationsIncluded?: boolean; violationMode?: string; violationExcluded?: string[]; violationDaysBefore?: { date: string; count: number; excluded: boolean }[]; violationDaysAfter?: { date: string; count: number; excluded: boolean }[]; rows: InitiativeReportMetric[]; students: number; baseStart: string; baseEnd: string; evalEnd: string; dBefore: number; dAfter: number; daysBefore: InitiativeReportDay[]; daysAfter: InitiativeReportDay[]; excluded: string[] };
  focusKeys: string[]; analysis: string[]; letterhead: Letterhead; detailed: boolean;
  goal: { target: number; achieved: number; pct: number; met: boolean; main: { label: string } } | null;
};

const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (s) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[s] ?? s));
const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
const statuses = { improved: "تحسن", declined: "تراجع", flat: "ثابت", unknown: "بيانات غير كافية" };
const number = (v: number) => v.toFixed(1);

/** One escaped report document powers both preview and paper; never recalculate initiative rules here. */
export function buildInitiativeReport(input: InitiativeReportInput) {
  const { results: r, letterhead: h, goal } = input;
  const comparable = r.students > 0 && r.dBefore > 0 && r.dAfter > 0;
  const metrics = r.rows.filter((m) => input.focusKeys.includes(m.key));
  const avg = (count: number, countDays: number) => countDays ? number(count / countDays) : "—";
  const table = `<table><thead><tr><th>المؤشر</th><th>العدد قبل</th><th>العدد بعد</th><th>أيام قبل / بعد</th><th>المتوسط اليومي قبل</th><th>المتوسط اليومي بعد</th><th>النسبة قبل</th><th>النسبة بعد</th><th>النتيجة</th></tr></thead><tbody>${metrics.map((m) => {
    const db = m.dBefore ?? r.dBefore, da = m.dAfter ?? r.dAfter;
    return `<tr><th>${escape(m.label)}</th><td>${db ? m.before : "—"}</td><td>${da ? m.after : "—"}</td><td>${db} / ${da}</td><td>${avg(m.before, db)}</td><td>${avg(m.after, da)}</td><td>${m.recordMode ? "مقارنة إدخالات" : db ? number(m.rb) + "٪" : "—"}</td><td>${m.recordMode ? "مقارنة إدخالات" : da ? number(m.ra) + "٪" : "—"}</td><td class="${m.status}">${statuses[m.status]}${m.status === "improved" || m.status === "declined" ? `<br>${number(Math.abs(m.imp))}٪` : ""}</td></tr>`;
  }).join("")}</tbody></table>`;
  const violationTable = (ds: { date: string; count: number; excluded: boolean }[], title: string) => `<h2>${title}</h2><table><thead><tr><th>التاريخ</th><th>عدد إدخالات المخالفات</th><th>الاحتساب</th></tr></thead><tbody>${[...ds].sort((a, b) => b.date.localeCompare(a.date)).map((d) => `<tr><td>${escape(d.date)}</td><td>${d.count}</td><td>${d.excluded ? "مستبعد" : "محتسب"}</td></tr>`).join("")}</tbody></table>`;
  const dailyColumns = [
    ...(r.impact ? [{ label: "إدخالات المعلمين والمتابعة", value: (d: InitiativeReportDay) => String(d.teacherEntries ?? 0) }] : []),
    ...(input.focusKeys.includes("absence") ? [{ label: "عدد الغياب", value: (d: InitiativeReportDay) => String(d.absenceCount) }, { label: "نسبة الغياب", value: (d: InitiativeReportDay) => number(d.absence) + "٪" }] : []),
    ...(input.focusKeys.includes("late") ? [{ label: "عدد التأخر", value: (d: InitiativeReportDay) => String(d.late ?? 0) }] : []),
    ...(input.focusKeys.includes("positive") ? [{ label: "عدد السلوكيات الإيجابية", value: (d: InitiativeReportDay) => String(d.positive) }] : []),
    ...(input.focusKeys.includes("tanafas") ? [{ label: "عدد إنجازات تنافس", value: (d: InitiativeReportDay) => String(d.tanafas ?? 0) }] : []),
  ];
  const dailyTable = (ds: InitiativeReportDay[], title: string) => `<section class="daily"><h2>${title}</h2><table><thead><tr><th>م</th><th>اليوم</th><th>التاريخ</th>${dailyColumns.map((c) => `<th>${c.label}</th>`).join("")}</tr></thead><tbody>${ds.length ? [...ds].sort((a, b) => b.date.localeCompare(a.date)).map((d, i) => `<tr><td>${i + 1}</td><td>${days[d.wd] ?? ""}</td><td dir="ltr">${escape(d.date)}</td>${dailyColumns.map((c) => `<td>${c.value(d)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${3 + dailyColumns.length}">لا توجد أيام مؤهلة للحساب في هذه الفترة</td></tr>`}</tbody></table></section>`;
  const recommendations = !comparable ? ["استكمال الرصد في الفترتين قبل إصدار حكم على أثر المبادرة."] : metrics.flatMap((m) => m.status === "unknown" ? [`استكمال أيام مقارنة ${m.label} بعد الاستبعاد.`] : m.recordMode ? ["متابعة انتظام رصد المعلمين؛ تغير عدد الإدخالات لا يثبت وحده تغير سلوك الطلاب."] : m.status === "declined" ? [`متابعة ${m.label} ومراجعة الأنشطة المطبقة؛ النسبة انتقلت من ${number(m.rb)}٪ إلى ${number(m.ra)}٪.`] : m.status === "flat" ? [`استمرار متابعة ${m.label} لفترة إضافية للتأكد من أثر التدخل.`] : [`الاستمرار في الأنشطة المرتبطة بـ${m.label} ومراقبة استدامة التحسن.`]);
  const impactTable = r.impact ? `<h2>تفاصيل الرصد والمتابعة</h2><table><thead><tr><th>النوع</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${Object.entries(impactCategories).map(([k,v]) => `<tr><th>${escape(v)}</th><td>${r.impact?.before.counts[k] ?? 0}</td><td>${r.impact?.after.counts[k] ?? 0}</td></tr>`).join("")}</tbody></table><h2>المعلمون — الرصد والمتابعة</h2><table><thead><tr><th>المعلم</th><th>قبل</th><th>بعد</th><th>أيام النشاط بعد</th><th>الطلاب بعد</th></tr></thead><tbody>${[...r.impact.after.rows].sort((a,b) => b.total-a.total || a.name.localeCompare(b.name,"ar")).map(t => `<tr><th>${escape(t.name)}</th><td>${r.impact?.before.rows.find(b=>b.id===t.id)?.total ?? 0}</td><td>${t.total}</td><td>${t.activeDays}</td><td>${t.students}</td></tr>`).join("")}</tbody></table>` : "";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escape(input.title)} — التقرير الإحصائي</title><style>
  @font-face{font-family:Tajawal;src:url('/fonts/Tajawal-Regular.woff2') format('woff2');font-display:swap}
  :root{--ink:#172a35;--muted:#52636b;--accent:#0f766e;--line:#c8d5d8;--wash:#eef5f5;--paper:#fff;--before:#778995;--good:#15803d;--bad:#b91c1c}
  *{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:Tajawal,Tahoma,Arial;font-size:12px;line-height:1.6;padding:12mm}h1{font-size:23px;margin:16px 0 3px}h2{font-size:15px;margin:16px 0 8px;border-right:3px solid var(--accent);padding-right:8px;break-after:avoid}p{margin:4px 0}.muted{color:var(--muted)}.letterhead{display:grid;grid-template-columns:1fr 90px 1fr;align-items:center;border-bottom:2px solid var(--accent);padding-bottom:10px;gap:10px}.letterhead img{max-width:80px;max-height:68px;object-fit:contain;justify-self:center}.left{text-align:left}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;border-bottom:1px solid var(--line);padding:10px 0}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.stat{background:var(--wash);border:1px solid var(--line);padding:8px;text-align:center}.stat b{display:block;font-size:22px;color:var(--accent)}.goal{padding:8px;border:1px solid var(--line);margin:10px 0}.charts{display:flex;gap:16px;flex-wrap:wrap;justify-content:center}.chart{text-align:center;break-inside:avoid}.pair{display:flex;justify-content:center;gap:12px}.improved{color:var(--good)}.declined{color:var(--bad)}.flat,.unknown{color:var(--muted)}table{width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed}th,td{padding:6px 3px;border:1px solid var(--line);text-align:center;overflow-wrap:anywhere}thead th{background:var(--wash)}tbody th{font-weight:600}thead{display:table-header-group}tr,.stats,.letterhead,.goal{break-inside:avoid}ul{margin:0;padding-right:20px}.notes{border-top:1px solid var(--line);margin-top:14px;padding-top:8px;font-size:10.5px}.signatures{display:flex;justify-content:space-between;margin-top:20px;break-inside:avoid}.daily{margin-top:18px}.detail-start{margin-top:18px}.warning{border:1px solid var(--line);background:var(--wash);padding:8px;margin:10px 0}svg{max-width:100%;height:auto}footer{font-size:10px;color:var(--muted);margin-top:12px}@page{size:A4 portrait;margin:12mm}@media print{body{padding:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}@media screen and (max-width:600px){body{padding:12px}.letterhead{grid-template-columns:1fr 60px 1fr;font-size:10px}.letterhead img{max-width:55px}.meta{grid-template-columns:1fr}table{font-size:9px}th,td{padding:4px 2px}.stats{gap:4px}.stat b{font-size:18px}}
  </style></head><body><header class="letterhead"><div>وزارة التعليم<br>${escape(h.educationDirectorate)}<br><b>${escape(h.schoolName)}</b></div>${h.ministryLogoUrl ? `<img alt="شعار وزارة التعليم" src="${escape(h.ministryLogoUrl)}">` : "<span></span>"}<div class="left">${escape(h.academicYear)}<br>${escape(h.department)}<br>تقرير إحصائي للمبادرات</div></header>
  <h1>${escape(input.title)}</h1><p class="muted">${escape(input.domain)} · ${escape(input.scope)}</p>${input.description ? `<p>${escape(input.description)}</p>` : ""}
  <div class="meta"><div><b>قبل — الفترة السابقة</b><p dir="ltr">${r.baseStart} — ${r.baseEnd}</p></div><div><b>بعد — فترة التنفيذ</b><p dir="ltr">${input.evalStart} — ${r.evalEnd}</p></div></div>
  <div class="stats"><div class="stat">طلاب النطاق<b>${r.students}</b></div><div class="stat">أيام الحساب قبل<b>${r.dBefore}</b></div><div class="stat">أيام الحساب بعد<b>${r.dAfter}</b></div></div>
  ${!comparable ? '<p class="warning">البيانات غير كافية للمقارنة؛ لا يمكن الحكم على التحسن أو تحقيق الهدف.</p>' : r.dBefore !== r.dAfter ? '<p class="warning">عدد الأيام المحتسبة مختلف بين الفترتين؛ تُقارن النسب والمتوسطات اليومية وليس الإجماليات وحدها.</p>' : ""}
  ${goal ? `<div class="goal"><b>الهدف: تحسن ${escape(goal.main.label)} بنسبة ${goal.target}٪</b><p>التحسن المتحقق: ${number(goal.achieved)}٪ · إنجاز الهدف: ${number(goal.pct)}٪ · ${goal.met ? "تحقق الهدف" : "لم يتحقق الهدف بعد"}</p></div>` : ""}
  <h2>مؤشرات المبادرة الرئيسية</h2><div class="charts">${metrics.map((m) => `<div class="chart"><b>${escape(m.label)}</b><div class="pair">${m.recordMode ? `<div>متوسط الإدخالات قبل: ${avg(m.before, m.dBefore ?? r.dBefore)}<br>متوسط الإدخالات بعد: ${avg(m.after, m.dAfter ?? r.dAfter)}</div>` : donutSvg(m.rb, "var(--before)", "var(--wash)", "قبل", 104) + donutSvg(m.ra, "var(--accent)", "var(--wash)", "بعد", 104)}</div><span class="${m.status}">${statuses[m.status]}</span></div>`).join("")}</div>
  <h2>الأعداد والنسب والمتوسطات اليومية</h2>${table}${input.focusKeys.includes("absence") ? `<p class="warning">المخالفات: ${r.violationsIncluded === false ? "غير محتسبة في هذه المبادرة" : r.violationMode === "records" ? "مقارنة متوسط إدخالات المعلمين يوميًا" : "نسبة الطلاب دون تكرار الطالب في اليوم"}. أعداد الإدخالات تتأثر بكثافة رصد المعلمين ولا تثبت وحدها تغير السلوك. الأيام المستبعدة من المخالفات فقط: ${(r.violationExcluded ?? []).length ? (r.violationExcluded ?? []).map(escape).join("، ") : "لا يوجد"}. السجلات الأصلية محفوظة.</p>` : ""}
  ${impactTable}<h2>تحليل النتائج</h2><ul>${input.analysis.map((l) => `<li>${escape(l)}</li>`).join("")}</ul><h2>المتابعة المقترحة</h2><ul>${recommendations.map((l) => `<li>${escape(l)}</li>`).join("")}</ul>
  <div class="notes">${r.impact ? "أثر معلم يعكس العمليات الفعلية المسجلة بأسماء المعلمين، مع مقارنة المتوسط اليومي على كل أيام الدوام. لا يثبت عدد الإدخالات وحده تحسن الطلاب أو استدامة الأثر." : `النسب محسوبة من الطلاب وأيام الحساب؛ تكرار رصد الطالب في اليوم يؤثر في عدد السجلات، وليس في نسبة تغطية الطلاب. الفرق بين النسب بالنقاط المئوية، ونسبة التحسن تقيس التحسن الممكن. تُستبعد الجمعة والسبت والإجازات والسجلات الملغاة والأيام التي غيابها صفر أو لم تُرصد؛ لذلك لا تمثل النتائج أيام الدوام كلها ولا تثبت أن المبادرة وحدها سببت التغير.`}${r.excluded.length ? `<p>الأيام المستبعدة يدويًا (${r.excluded.length}): ${r.excluded.map(escape).join("، ")}</p>` : ""}</div>
  ${input.detailed ? `<div class="detail-start"><h2>السجل اليومي — مرتّب من الأحدث</h2>${dailyTable(r.daysAfter, "بعد — أيام التنفيذ")}${dailyTable(r.daysBefore, "قبل — الأيام السابقة")}${!input.focusKeys.includes("violations") || r.violationsIncluded === false ? "" : violationTable(r.violationDaysAfter ?? [], "المخالفات بعد — الإدخالات والأيام المستبعدة") + violationTable(r.violationDaysBefore ?? [], "المخالفات قبل — الإدخالات والأيام المستبعدة")}</div>` : ""}
  <div class="signatures"><div>وكيل المدرسة<br>${escape(h.vicePrincipalName)}</div><div>مدير المدرسة<br>${escape(h.principalName)}</div></div><footer>تاريخ إصدار التقرير: ${escape(new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeZone: "Asia/Riyadh" }).format(new Date()))}</footer></body></html>`;
}

export async function printInitiativeReport(html: string) {
  document.getElementById("ini-print-frame")?.remove();
  const frame = document.createElement("iframe");
  frame.id = "ini-print-frame";
  frame.title = "طباعة التقرير الإحصائي";
  frame.style.cssText = "position:fixed;width:1px;height:1px;border:0;right:0;bottom:0;opacity:0";
  document.body.appendChild(frame);
  const w = frame.contentWindow;
  if (!w) { frame.remove(); throw new Error("تعذر فتح الطباعة"); }
  w.document.open(); w.document.write(html); w.document.close();
  await w.document.fonts.ready;
  await Promise.all(Array.from(w.document.images).map((img) => img.decode().catch(() => undefined)));
  await new Promise<void>((resolve) => w.requestAnimationFrame(() => w.requestAnimationFrame(() => resolve())));
  w.focus(); w.print();
}