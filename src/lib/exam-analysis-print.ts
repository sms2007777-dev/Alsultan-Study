import type { ExamAnalysisResult } from "@/lib/exam-analysis.functions";
import { getLetterhead } from "@/lib/letterhead";
import { printFontHead } from "@/lib/print-font";

type ExamInfo = {
  title: string;
  subjectName: string;
  gradeName: string;
  className: string;
  date: string;
  maxScore: number;
  count: number;
};

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
const list = (items: string[]) =>
  items.length
    ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`
    : `<p class="muted">لا يوجد</p>`;

export async function printExamAnalysis(exam: ExamInfo, result: ExamAnalysisResult) {
  const win = window.open("", "_blank");
  if (!win) throw new Error("اسمح بالنوافذ المنبثقة للطباعة");
  win.document.write("<p dir='rtl' style='font-family:sans-serif'>جارٍ تجهيز التقرير…</p>");
  let head = {
    educationDirectorate: "",
    schoolName: "",
    ministryLogoUrl: null as string | null,
    principalName: "",
    vicePrincipalName: "",
  };
  try {
    head = await getLetterhead();
  } catch {
    /* keep defaults */
  }
  const urgent = result.needsSupport.filter((s) => s.percent < 50);
  const support = result.needsSupport.filter((s) => s.percent >= 50);
  const rows = (items: ExamAnalysisResult["needsSupport"], start: number) =>
    items
      .map(
        (s, i) =>
          `<tr><td>${start + i + 1}</td><td class="name">${esc(s.name)}</td><td>${esc(s.score)} / ${esc(s.maxScore)}</td><td>${esc(s.percent)}%</td><td>${esc(s.level)}</td><td class="txt">${esc(s.comment)}${s.interventions.length ? `<ul>${s.interventions.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</td></tr>`,
      )
      .join("");
  const table = (title: string, cls: string, items: ExamAnalysisResult["needsSupport"]) =>
    items.length
      ? `<h3 class="${cls}">${title} (${items.length})</h3><table><thead><tr><th>م</th><th>الطالب</th><th>الدرجة</th><th>النسبة</th><th>المستوى</th><th>الملاحظة والتدخلات المقترحة</th></tr></thead><tbody>${rows(items, 0)}</tbody></table>`
      : "";
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>تحليل نتائج ${esc(exam.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:14mm 12mm}
*{box-sizing:border-box}body{font-family:Tajawal,Tahoma,sans-serif;color:#1f2937;margin:0;font-size:12.5px;line-height:1.7}
.head{display:flex;flex-direction:column;align-items:center;border-bottom:1px solid #cbd5e1;padding-bottom:8px;margin-bottom:12px}
.identity{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;min-height:78px}
.identity img{height:66px;width:82px;object-fit:contain;flex-shrink:0}
.identity .divider{height:58px;width:2px;background:#159b97;flex-shrink:0}
.identity .r{font-weight:700;font-size:12px;line-height:1.8;text-align:right}
.head .l{display:flex;justify-content:space-between;gap:12px;width:100%;font-size:11px;color:#475569;padding-top:6px}
h1{text-align:center;color:#0f5132;font-size:20px;margin:6px 0 10px}
.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px}
.meta div{border:1px solid #d1d5db;border-radius:6px;padding:5px 8px;background:#f9fafb}.meta b{display:block;font-size:10.5px;color:#6b7280}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.stats div{text-align:center;border-radius:8px;padding:8px;border:1px solid #e5e7eb}.stats strong{display:block;font-size:20px}
.box{border:1px solid #d1d5db;border-radius:8px;padding:8px 12px;margin-bottom:10px;break-inside:avoid}
.box h2,h3{margin:0 0 4px;font-size:14px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ok{color:#047857}.bad{color:#b91c1c}.warn{color:#b45309}
ul{margin:2px 0;padding-inline-start:18px}
table{width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11.5px}
th{background:#0f5132;color:#fff;padding:5px}td{border:1px solid #d1d5db;padding:4px 6px;text-align:center;vertical-align:top}
td.name{font-weight:700;white-space:nowrap}td.txt{text-align:right}tr{break-inside:avoid}tbody tr:nth-child(even){background:#f9fafb}
.muted{color:#6b7280}.sign{display:flex;justify-content:space-between;margin-top:28px;font-weight:700}
.sign div{text-align:center;min-width:180px}.sign span{display:block;margin-top:26px;border-top:1px dotted #6b7280;padding-top:3px;font-weight:400}
.foot{margin-top:12px;font-size:10.5px;color:#6b7280;text-align:center}
</style>${printFontHead()}</head><body>
<div class="head">
<div class="identity">${head.ministryLogoUrl ? `<img src="${esc(head.ministryLogoUrl)}" alt="شعار وزارة التعليم">` : ""}
<span class="divider" aria-hidden="true"></span>
<div class="r">المملكة العربية السعودية<br>وزارة التعليم<br>${esc(head.educationDirectorate || "الإدارة العامة للتعليم بالمنطقة الشرقية")}<br>${esc(head.schoolName || "اسم المدرسة")}</div></div>
<div class="l"><span>التاريخ: ${esc(new Date().toLocaleDateString("ar-SA"))}</span><span>المادة: ${esc(exam.subjectName)}</span></div></div>
<h1>تقرير تحليل نتائج الاختبار</h1>
<div class="meta"><div><b>الاختبار</b>${esc(exam.title)}</div><div><b>الصف / الفصل</b>${esc(exam.gradeName)} / ${esc(exam.className)}</div><div><b>تاريخ الاختبار</b>${esc(exam.date)}</div><div><b>الدرجة العظمى</b>${esc(exam.maxScore)}</div></div>
<div class="stats"><div><strong>${exam.count}</strong>عدد الطلاب</div><div class="bad"><strong>${urgent.length}</strong>دعم عاجل (&lt;50%)</div><div class="warn"><strong>${support.length}</strong>يحتاج دعمًا (50%–69%)</div></div>
<div class="box"><h2>خلاصة التحليل</h2><p style="margin:0">${esc(result.summary)}</p></div>
<div class="grid2"><div class="box"><h2 class="ok">نقاط القوة</h2>${list(result.strengths)}</div><div class="box"><h2 class="bad">نقاط الضعف</h2>${list(result.weaknesses)}</div></div>
${table("طلاب الدعم العاجل", "bad", urgent)}${table("طلاب يحتاجون دعمًا", "warn", support)}
${result.needsSupport.length ? "" : `<div class="box ok">لا يوجد طلاب يحتاجون إلى دعم في هذا الاختبار.</div>`}
<div class="box"><h2>التدخلات العامة المقترحة للفصل</h2>${list(result.generalInterventions)}</div>
<div class="sign"><div>معلم المادة<span>الاسم والتوقيع</span></div><div>وكيل الشؤون التعليمية<span>${esc(head.vicePrincipalName) || "الاسم والتوقيع"}</span></div><div>مدير المدرسة<span>${esc(head.principalName) || "الاسم والتوقيع"}</span></div></div>
<p class="foot">تحليل استرشادي يساعد في بناء الخطة العلاجية، والقرار النهائي للمعلم.</p>
<script>window.onload=()=>document.fonts.ready.then(()=>window.print())</script></body></html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
