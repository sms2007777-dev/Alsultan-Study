import QRCode from "qrcode";
import regularFont from "@/assets/fonts/thmanyahsans-Regular.woff2.asset.json";
import boldFont from "@/assets/fonts/thmanyahsans-Bold.woff2.asset.json";
import ministryLogo from "@/assets/ministry-of-education-logo-transparent.png.asset.json";
import {
  tableRowCount,
  countRowChecks,
  resolveAutoValue,
  resolveHijriYearLabel,
  stripSchoolPrefix,
  type BehaviorFormDef,
  type FormBlock,
  type FormSchoolInfo,
  type FormStudentInfo,
  type FormValues,
  type TableSpec,
} from "@/lib/behavior-forms";

export type BehaviorFormRenderOptions = {
  form: BehaviorFormDef;
  school: FormSchoolInfo;
  student: FormStudentInfo;
  values: FormValues;
  todayHijri: string;
  qrDataUrl?: string | null;
};

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );

export async function generateRulesQrDataUrl(url: string): Promise<string | null> {
  const clean = url.trim();
  if (!clean) return null;
  try {
    return await QRCode.toDataURL(clean, {
      width: 148,
      margin: 1,
      color: { dark: "#061d32", light: "#ffffff" },
    });
  } catch {
    return null;
  }
}

function fieldVal(key: string, src: string, opts: BehaviorFormRenderOptions): string {
  const stored = opts.values[key];
  if (typeof stored === "string") return stored;
  return resolveAutoValue(src, opts.school, opts.student, opts.todayHijri);
}

function renderField(
  key: string,
  label: string,
  src: string,
  flags: string,
  opts: BehaviorFormRenderOptions,
  bare = false,
): string {
  const val = fieldVal(key, src, opts);
  const isTa = flags.includes("ta");
  const box = isTa
    ? `<div class="ta-val">${esc(val).replace(/\n/g, "<br>") || "&nbsp;"}</div>`
    : `<span class="val">${esc(val) || "&nbsp;"}</span>`;
  if (bare) return box;
  return `<div class="f ${flags}"><span class="lbl">${esc(label)}</span>${box}</div>`;
}

function renderTable(T: TableSpec, k: string, opts: BehaviorFormRenderOptions): string {
  const fx = T.fx ?? [];
  const head = T.head.map((h) => `<th>${esc(h)}</th>`).join("");
  let rowsHtml = "";
  for (let r = 0, n = tableRowCount(T, k, opts.values); r < n; r += 1) {
    rowsHtml += "<tr>";
    T.cols.forEach((col, c) => {
      const fixed = fx[r]?.[c];
      const key = `${k}t${r}_${c}`;
      if (fixed?.s) {
        rowsHtml += `<td class="st">${esc(fixed.s)}</td>`;
        return;
      }
      if (col === "n") {
        rowsHtml += `<td class="num">${r + 1}</td>`;
        return;
      }
      if (col === "chk5") {
        let boxes = "";
        for (let n = 1; n <= 5; n += 1) {
          const checked = opts.values[`${key}_${n}`] === true;
          boxes += `<span class="cb-item"><span class="cb${checked ? " on" : ""}">${checked ? "✓" : ""}</span><i>${n}</i></span>`;
        }
        rowsHtml += `<td><div class="c5">${boxes}</div></td>`;
        return;
      }
      if (col === "tot") {
        const total = countRowChecks(opts.values, k, r, T.cols.length);
        rowsHtml += `<td class="tot">${total || ""}</td>`;
        return;
      }
      const val = fieldVal(key, fixed?.src ?? "", opts);
      rowsHtml += `<td class="cell">${esc(val)}</td>`;
    });
    rowsHtml += "</tr>";
  }
  return `<div class="tw"><table><thead><tr>${head}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
}

function renderBlocks(
  blocks: FormBlock[],
  prefix: string,
  opts: BehaviorFormRenderOptions,
): string {
  return blocks
    .map((x, i) => {
      const k = `${prefix}${i}`;
      let out = "";
      if (x.h) out += `<h3>${esc(x.h)}</h3>`;
      if (x.p) out += `<p class="para">${esc(x.p).replace(/\n/g, "<br>")}</p>`;
      if (x.f) {
        out += `<div class="row">${x.f.map((f, j) => renderField(`${k}.${j}`, f[0], f[1], f[2] ?? "", opts)).join("")}</div>`;
      }
      if (x.cols) {
        out += `<div class="cols">${x.cols
          .map(
            (c, j) =>
              `<div class="col">${c.h ? `<h4>${esc(c.h)}</h4>` : ""}<div class="row one">${c.f
                .map((f, m) => renderField(`${k}c${j}.${m}`, f[0], f[1], f[2] ?? "", opts))
                .join("")}</div></div>`,
          )
          .join("")}</div>`;
      }
      if (x.sec && x.b) {
        out += `<div class="sec"><div class="sl">${esc(x.sec)}</div><div class="sb">${renderBlocks(x.b, `${k}s`, opts)}</div></div>`;
      }
      if (x.lines) {
        out += `<ol class="ln">${Array.from({ length: x.lines }, (_, n) => `<li>${renderField(`${k}l${n}`, "", "", "", opts, true)}</li>`).join("")}</ol>`;
      }
      if (x.chk) {
        const items = x.chk.o
          .map((o, idx) => {
            const label = typeof o === "string" ? o : o.t;
            const key = x.chk?.radio ? k : `${k}o${idx}`;
            const checked = x.chk?.radio
              ? String(opts.values[key] ?? "") === String(idx)
              : opts.values[key] === true;
            const extra =
              typeof o !== "string" && o.x
                ? renderField(`${k}x${idx}`, "", "", "", opts, true)
                : "";
            return `<span class="chk-op"><span class="cb${checked ? " on" : ""}">${checked ? "✓" : ""}</span> ${esc(label)} ${extra}</span>`;
          })
          .join("");
        out += `<div class="chk"><b>${esc(x.chk.l)}</b>${items}</div>`;
      }
      if (x.table) out += renderTable(x.table, k, opts);
      if (x.note) {
        out += `<div class="note"><b>ملحوظة :</b><ol>${x.note.map((n) => `<li>${esc(n)}</li>`).join("")}</ol></div>`;
      }
      if (x.qr) {
        const qrBox = opts.qrDataUrl
          ? `<img class="qrimg" src="${opts.qrDataUrl}" alt="رمز QR" />`
          : `<div class="qrbox">مساحة رمز QR</div>`;
        out += `<div class="qrline">${qrBox}<div>نأمل الاطلاع على قواعد السلوك والمواظبة لطلاب التعليم العام الإصدار الرابع من خلال الباركود المرفق ....${
          opts.school.link ? `<br><span class="qrlink">${esc(opts.school.link)}</span>` : ""
        }</div></div>`;
      }
      return out;
    })
    .join("");
}

export function buildBehaviorFormHtml(opts: BehaviorFormRenderOptions): string {
  const schoolShort = stripSchoolPrefix(opts.school.school);
  const year = resolveHijriYearLabel(opts.school.year);
  const logoUrl = opts.school.logo || ministryLogo.url;
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(opts.form.t)}</title><style>
@font-face{font-family:"ThmanyahForm";src:url("${regularFont.url}") format("woff2");font-weight:400;font-display:block}
@font-face{font-family:"ThmanyahForm";src:url("${boldFont.url}") format("woff2");font-weight:700;font-display:block}
*{box-sizing:border-box}
:root{--hd:#061d32;--bl:#1e407c;--gr:#149b97;--gy:#f0f2f2;--line:#192b3f;--ink:#192b3f}
body{margin:0;background:#fff;color:var(--ink);font-family:"ThmanyahForm",Tahoma,Arial,sans-serif;font-size:13px;line-height:1.65;letter-spacing:0}
.sheet{width:794px;min-height:1123px;margin:0 auto;background:#fff;overflow:hidden;display:flex;flex-direction:column}
.hd{background:var(--hd);color:#fff;border-radius:0 0 28px 28px;padding:16px 20px 26px;border-top:6px solid transparent;background-image:linear-gradient(var(--hd),var(--hd)),linear-gradient(90deg,var(--bl),var(--gr));background-origin:border-box;background-clip:padding-box,border-box}
.hd-in{display:flex;align-items:center;justify-content:center;gap:18px}
.hd-txt{display:flex;flex-direction:column;text-align:right;font-size:14px;line-height:1.5}
.hd-txt b{font-weight:700}.hd-txt span{color:#20cbba;font-weight:700}
.hd-sep{width:1px;height:46px;background:#149b97}
.hd-logo img{max-height:48px;max-width:140px;object-fit:contain;filter:brightness(0) invert(1)}
.pill{width:fit-content;margin:-14px 24px 0 auto;position:relative;background:var(--hd);color:#fff;border:1px solid var(--bl);border-radius:8px;padding:3px 16px;font-size:12.5px;font-weight:700}
.body{flex:1;padding:14px 26px 18px;display:flex;flex-direction:column;gap:12px}
.secret{text-align:center;font-weight:700;font-size:16px;text-decoration:underline;color:#b42335}
.ttl{text-align:center;font-size:20px;font-weight:700;text-decoration:underline;text-underline-offset:6px;margin:2px 0 4px}
h3{margin:4px 0 0;font-size:13.5px;font-weight:700;text-decoration:underline;text-underline-offset:4px}
h4{margin:0 0 6px;font-size:13px;font-weight:700;text-align:center}
.para{margin:0;text-align:justify}
.row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 18px}
.row.one{grid-template-columns:1fr;gap:6px}
.f{display:flex;align-items:flex-end;gap:6px;min-width:0}
.f.full{grid-column:1/-1}
.f.ta{flex-direction:column;align-items:stretch;gap:3px}
.lbl{font-weight:700;font-size:12.5px;flex:none}
.val{flex:1;min-width:0;border-bottom:1.5px dotted var(--line);padding:1px 6px;min-height:22px;word-break:normal;overflow-wrap:break-word}
.ta-val{border:1.5px dotted var(--line);padding:5px 8px;min-height:42px;word-break:normal;overflow-wrap:break-word}
.sec{display:grid;grid-template-columns:78px minmax(0,1fr);border:2px solid var(--line);break-inside:avoid}
.sec+.sec{border-top-width:0}
.sl{background:var(--bl);color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center;padding:6px;font-size:13px}
.sb{padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;break-inside:avoid}
.sec .col{background:var(--gy);padding:8px 10px}
.tw{border:1.5px solid var(--line)}
table{border-collapse:collapse;width:100%;font-size:11.5px}
th{background:var(--bl);color:#fff;font-weight:700;padding:5px 4px;border:1px solid var(--line);word-break:normal;overflow-wrap:normal}
td{border:1px solid var(--line);padding:4px 5px;min-height:24px;vertical-align:middle;word-break:normal;overflow-wrap:normal}
td.num{text-align:center;width:28px;font-weight:700}
td.st{background:var(--gy);font-weight:600}
td.tot{text-align:center;font-weight:700;width:52px}
td.cell{min-height:24px}
.c5{display:flex;justify-content:center;gap:6px}
.cb-item{display:inline-flex;flex-direction:column;align-items:center;font-size:9.5px;line-height:1.1}
.cb{display:inline-grid;place-items:center;width:13px;height:13px;border:1.2px solid var(--line);border-radius:2px;font-size:10px;font-weight:700}
.cb.on{background:var(--bl);color:#fff;border-color:var(--bl)}
.ln{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;counter-reset:l}
.ln li{counter-increment:l;display:flex;gap:6px;align-items:flex-end}
.ln li::before{content:counter(l) ".";font-weight:700;min-width:18px}
.chk{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
.chk-op{display:inline-flex;align-items:center;gap:5px}
.chk-op .val{min-width:120px;display:inline-block}
.note{font-size:12px}.note b{text-decoration:underline}.note ol{margin:3px 0 0;padding-inline-start:20px;color:#b42335}
.qrline{display:flex;gap:12px;align-items:center;font-size:12px;margin-top:4px;break-inside:avoid}
.qrimg{width:76px;height:76px;border:1px solid #d4dde0;border-radius:6px;flex:none}
.qrbox{width:76px;height:76px;border:1.5px dashed #9fb2b8;display:grid;place-items:center;font-size:10px;color:#55696f;text-align:center;flex:none}
.qrlink{color:#149b97;direction:ltr;unicode-bidi:embed}
.ft{margin-top:auto;border-radius:16px 16px 0 0;background:linear-gradient(90deg,var(--bl),var(--gr));color:#fff;text-align:center;padding:8px 12px;font-size:12.5px;font-weight:700}
@page{size:A4;margin:0}
@media print{html,body{margin:0;width:210mm}.sheet{width:210mm;height:297mm;min-height:0;page-break-after:avoid}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body>
<article class="sheet">
  <header class="hd">
    <div class="hd-in">
      <div class="hd-txt"><span>المملكة العربية السعودية</span><span>وزارة التعليم</span><b>${esc(opts.school.edara || "الإدارة العامة للتعليم بالمنطقة الشرقية")}</b><b>${esc(opts.school.school || "ابتدائية طارق بن زياد")}</b></div>
      <div class="hd-sep"></div>
      <div class="hd-logo"><img src="${esc(logoUrl)}" alt="شعار وزارة التعليم" /></div>
    </div>
  </header>
  ${schoolShort ? `<div class="pill">${esc(opts.school.school || schoolShort)}</div>` : ""}
  <div class="body">
    ${opts.form.secret ? `<div class="secret">سري</div>` : ""}
    <div class="ttl">${esc(opts.form.t)}</div>
    ${renderBlocks(opts.form.b, "b", opts)}
  </div>
  <footer class="ft">نماذج قواعد السلوك والمواظبة للعام الدراسي ${esc(year)}هـ</footer>
</article>
</body></html>`;
}

async function mountHiddenFrame(html: string): Promise<HTMLIFrameElement> {
  const frame = document.createElement("iframe");
  frame.title = "تجهيز نموذج قواعد السلوك والمواظبة";
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;pointer-events:none";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error("تعذر تجهيز صفحة الطباعة");
  }
  doc.open();
  doc.write(html.replace("<head>", `<head><base href="${window.location.origin}/">`));
  doc.close();
  void doc.body.offsetHeight;
  await doc.fonts.ready;
  await Promise.all(
    Array.from(doc.images).map((img) =>
      img.complete ? Promise.resolve() : img.decode().catch(() => undefined),
    ),
  );
  await new Promise<void>((r) =>
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => r())),
  );
  return frame;
}

/** Prints one self-contained A4 HTML sheet through a hidden frame. */
export async function printFormHtml(html: string): Promise<void> {
  const frame = await mountHiddenFrame(html);
  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return;
  }
  const cleanup = () => {
    win.removeEventListener("afterprint", cleanup);
    window.setTimeout(() => frame.remove(), 300);
  };
  win.addEventListener("afterprint", cleanup);
  win.focus();
  win.print();
  window.setTimeout(() => frame.remove(), 60_000);
}

/** Saves one self-contained A4 HTML sheet as a single-page PDF. */
export async function downloadFormHtmlPdf(html: string, fileName: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);
  const frame = await mountHiddenFrame(html);
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error("تعذر تجهيز ملف PDF");
    const target = (doc.querySelector(".sheet") as HTMLElement | null) ?? doc.body;
    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      windowWidth: 794,
      windowHeight: target.scrollHeight,
      height: target.scrollHeight,
    });
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const imgH = (canvas.height * 210) / canvas.width;
    const fit = Math.min(1, 297 / imgH);
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.95),
      "JPEG",
      (210 - 210 * fit) / 2,
      0,
      210 * fit,
      imgH * fit,
    );
    pdf.save(fileName);
  } finally {
    frame.remove();
  }
}

export async function printBehaviorForm(opts: BehaviorFormRenderOptions): Promise<void> {
  const qrDataUrl =
    opts.qrDataUrl ??
    (opts.form.id === "commit" ? await generateRulesQrDataUrl(opts.school.link) : null);
  const html = buildBehaviorFormHtml({ ...opts, qrDataUrl });
  const frame = await mountHiddenFrame(html);
  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return;
  }
  const cleanup = () => {
    win.removeEventListener("afterprint", cleanup);
    window.setTimeout(() => frame.remove(), 300);
  };
  win.addEventListener("afterprint", cleanup);
  win.focus();
  win.print();
  window.setTimeout(() => frame.remove(), 60_000);
}

export async function downloadBehaviorFormPdf(opts: BehaviorFormRenderOptions): Promise<void> {
  const qrDataUrl =
    opts.qrDataUrl ??
    (opts.form.id === "commit" ? await generateRulesQrDataUrl(opts.school.link) : null);
  const html = buildBehaviorFormHtml({ ...opts, qrDataUrl });
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);
  const frame = await mountHiddenFrame(html);
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error("تعذر تجهيز ملف PDF");
    const target = (doc.querySelector(".sheet") as HTMLElement | null) ?? doc.body;
    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      windowWidth: 794,
      windowHeight: target.scrollHeight,
      height: target.scrollHeight,
    });
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = 210;
    const pageH = 297;
    const imgH = (canvas.height * pageW) / canvas.width;

    if (imgH <= pageH + 10) {
      const fit = Math.min(1, pageH / imgH);
      pdf.addImage(
        canvas.toDataURL("image/jpeg", 0.95),
        "JPEG",
        (210 - pageW * fit) / 2,
        0,
        pageW * fit,
        imgH * fit,
      );
    } else {
      const slicePx = Math.floor((pageH / imgH) * canvas.height);
      let y = 0;
      let page = 0;
      while (y < canvas.height) {
        const h = Math.min(slicePx, canvas.height - y);
        const slice = document.createElement("canvas");
        slice.width = canvas.width;
        slice.height = h;
        const ctx = slice.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, slice.width, slice.height);
          ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        }
        if (page > 0) pdf.addPage();
        pdf.addImage(
          slice.toDataURL("image/jpeg", 0.95),
          "JPEG",
          0,
          0,
          pageW,
          (h * pageW) / canvas.width,
        );
        y += slicePx;
        page += 1;
      }
    }
    const suffix = opts.student.name ? ` - ${opts.student.name}` : "";
    pdf.save(`${opts.form.t}${suffix}.pdf`);
  } finally {
    frame.remove();
  }
}
