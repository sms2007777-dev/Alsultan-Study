import type { BehaviorCardSnapshot } from "./behavior-card";
import { behaviorAlert } from "./behavior-card";
import ministry from "@/assets/ministry-of-education-logo-transparent.png.asset.json";
import regular from "@/assets/fonts/thmanyahsans-Regular.woff2.asset.json";
import bold from "@/assets/fonts/thmanyahsans-Bold.woff2.asset.json";
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
const date = (v: string) =>
  new Intl.DateTimeFormat("ar-SA", {
    dateStyle: "medium",
    calendar: "gregory",
    timeZone: "Asia/Riyadh",
  }).format(new Date(`${v}T12:00:00Z`));
export function buildBehaviorCardReport(
  s: BehaviorCardSnapshot,
  range?: { start: number; end: number },
) {
  const alert = behaviorAlert(s.yearCount);
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>بطاقة متابعة السلوك</title><style>
 @font-face{font-family:BehaviorSans;src:url('${regular.url}');font-weight:400}@font-face{font-family:BehaviorSans;src:url('${bold.url}');font-weight:700}
 :root{--green:#07a869;--blue:#3d7eb9;--teal:#0da9a6;--ink:#15445a;--purple:#351375;--muted:#63777b;--line:#e0e8eb;--soft:#f1f9f8;--paper:#fff;--danger:#b42335;--danger-soft:#fff0f1;--warning:#996700;--warning-soft:#fff7df;--brand:linear-gradient(90deg,var(--blue),var(--teal),var(--green))}
 *{box-sizing:border-box}body{margin:0;padding:25px 28px;background:var(--paper);color:var(--ink);font-family:BehaviorSans,Arial,sans-serif;font-size:14px;line-height:1.75;letter-spacing:0}header{display:flex;flex-direction:column;align-items:center;border-bottom:1px solid var(--line);padding-bottom:14px}header .official{display:flex;align-items:center;justify-content:center;gap:14px;width:100%}header img{width:112px;height:70px;object-fit:contain;flex-shrink:0}header .divider{width:2px;height:58px;background:var(--teal);flex-shrink:0}header .identity-text{font-size:12px;line-height:1.8;text-align:right}header strong{color:var(--purple)}.left{text-align:center;font-size:12px;color:var(--muted);padding-top:6px}h1{text-align:center;font-size:28px;color:var(--purple);margin:20px 0 0}.subtitle{text-align:center;color:var(--muted);margin:0 0 18px}.rule{height:3px;background:var(--brand);width:240px;margin:0 auto 20px}.identity{background:var(--soft);border-right:4px solid var(--green);display:grid;grid-template-columns:1.5fr 1fr;gap:14px;padding:16px}.label{display:block;font-size:12px;color:var(--muted)}.identity b{font-size:19px}.stats{display:grid;grid-template-columns:1fr 1fr 1.3fr;gap:12px;margin:20px 0}.stat{border:1px solid var(--line);padding:12px;border-radius:6px}.stat strong{display:block;font-size:27px}.stat.urgent{background:var(--danger-soft);color:var(--danger)}.stat.warning{background:var(--warning-soft);color:var(--warning)}.stat:last-child strong{font-size:19px}.stat:last-child .label{color:inherit}h2{font-size:18px;color:var(--teal);margin:20px 0 10px}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:13px}thead{background:var(--brand);color:var(--paper);display:table-header-group}th,td{padding:10px 7px;text-align:right;vertical-align:top;word-break:normal;overflow-wrap:normal;hyphens:none;border-bottom:1px solid var(--line)}td b,td small{display:block}td small{font-size:12px;color:var(--muted)}tbody tr:nth-child(even){background:var(--soft)}tr{break-inside:avoid}.recommendation{border-right:4px solid var(--green);padding-right:15px;white-space:pre-wrap}.follow{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line);padding-top:15px;margin-top:20px;gap:16px;break-inside:avoid}.closing{text-align:center;color:var(--green);margin:20px 0}.footer{border-top:2px solid var(--teal);color:var(--muted);font-size:11px;padding-top:10px}@page{size:A4;margin:10mm}@media print{body{padding:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}@media screen and (max-width:520px){body{padding:14px;font-size:13px}header{grid-template-columns:1fr 90px;font-size:11px}header img{width:90px;height:55px}.left{grid-column:1/-1;text-align:right}h1{font-size:24px}.identity{grid-template-columns:1fr}.stats{gap:6px}.stat{padding:8px}.stat:last-child strong{font-size:15px}table{font-size:11px}th,td{padding:8px 4px}td small{font-size:10px}.follow{grid-template-columns:1fr}}
 </style></head><body><header><div class="official"><img src="${ministry.url}" alt="شعار وزارة التعليم"><span class="divider" aria-hidden="true"></span><div class="identity-text">المملكة العربية السعودية<br>وزارة التعليم<br>${esc(s.directorate || "الإدارة العامة للتعليم بالمنطقة الشرقية")}<br><strong>${esc(s.schoolName || "اسم المدرسة")}</strong></div></div><div class="left">تاريخ الإصدار: ${esc(date(s.issuedOn))} · العام الدراسي: ${esc(s.yearLabel)}</div></header><h1>بطاقة متابعة السلوك</h1><p class="subtitle">متابعة الطالب والتواصل مع ولي الأمر</p><div class="rule"></div><section class="identity"><div><span class="label">اسم الطالب</span><b>${esc(s.studentName)}</b></div><div><span class="label">الصف والفصل</span><b>${esc(s.gradeName)} — ${esc(s.className)}</b></div><div><span class="label">فترة احتساب التنبيه</span>العام الدراسي الحالي</div><div><span class="label">المخالفات المشمولة بالبطاقة</span>${s.records.length}</div></section><section class="stats"><div class="stat"><span class="label">مخالفات العام الحالي</span><strong>${s.yearCount}</strong></div><div class="stat"><span class="label">المشمولة بهذه البطاقة</span><strong>${s.records.length}</strong></div><div class="stat ${alert}"><span class="label">حالة المتابعة</span><strong>${alert === "urgent" ? "أولوية متابعة" : alert === "warning" ? "تنبيه للمتابعة" : "متابعة سلوكية"}</strong></div></section><h2>تفاصيل المخالفات</h2><table><colgroup><col style="width:6%"><col style="width:20%"><col style="width:50%"><col style="width:24%"></colgroup><thead><tr><th>م</th><th>التاريخ</th><th>المخالفة وتفاصيلها</th><th>المعلم الراصد</th></tr></thead><tbody>${s.records
   .slice(range?.start ?? 0, range?.end ?? s.records.length)
   .map(
     (r, i) =>
       `<tr><td>${i + 1 + (range?.start ?? 0)}</td><td>${esc(date(r.date))}</td><td><b>${esc(r.category)}</b><small>${esc(r.description)}</small></td><td>${esc(r.teacher)}</td></tr>`,
   )
   .join(
     "",
   )}</tbody></table><h2>التوصية التربوية</h2><p class="recommendation">${esc(s.recommendation)}</p><section class="follow"><div><span class="label">المسؤول عن المتابعة</span><b>${esc(s.responsibleRole)} / ${esc(s.responsibleName)}</b></div>${s.reviewDate ? `<div><span class="label">موعد المراجعة المقترح</span><b>${esc(date(s.reviewDate))}</b></div>` : ""}</section><p class="closing">بتعاون الأسرة والمدرسة ندعم تحسّن سلوك الطالب ونجاحه.</p><div class="footer">خاص بولي أمر الطالب · يُرجى عدم إعادة النشر</div></body></html>`;
}
