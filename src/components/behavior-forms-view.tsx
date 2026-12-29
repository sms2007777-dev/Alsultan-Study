import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, Printer, Save, Trash2, Eraser, FilePlus2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Module, Loading } from "@/components/shared-ui";
import {
  BEHAVIOR_FORMS,
  applyViolationToForm,
  countRowChecks,
  emptyStudentInfo,
  formatViolationDegree,
  getUmAlQuraHijri,
  resolveAutoValue,
  smartListFor,
  PERIOD_OPTIONS,
  STATIC_LISTS,
  actionsForDegree,
  degreeNumberFromLabel,
  formatArabicWeekday,
  type SmartList,
  resolveHijriYearLabel,
  stripSchoolPrefix,
  tableRowCount,
  snapshotBehaviorFormValues,
  captureCaseManualEdits,
  type BehaviorFormId,
  type FormBlock,
  type FormSchoolInfo,
  type FormStudentInfo,
  type FormValues,
  type TableSpec,
} from "@/lib/behavior-forms";
import {
  deleteBehaviorFormEntry,
  getBehaviorFormEntries,
  getBehaviorFormsDirectory,
  getStudentViolationsForForms,
  saveBehaviorFormEntry,
  verifyBehaviorFormEntry,
  getBehaviorFormLookups,
  getStudentCasesForForms,
  type SavedBehaviorFormEntry,
} from "@/lib/behavior-forms-data";
import { teacherStudentWatchValues } from "@/lib/teacher-watch-register";
import { downloadBehaviorFormPdf, printBehaviorForm } from "@/lib/behavior-forms-export";
import { getLetterhead, saveLetterhead } from "@/lib/letterhead";
import ministryLogo from "@/assets/ministry-of-education-logo-transparent.png.asset.json";

const css = `
.bf{--hd:#0d3b49;--bl:#3b79b6;--gr:#3fb67a;--gy:#f0f2f2;--auto:#dff2e8;--line:#11262d;color:#11262d;background:#fff;font-family:"Thmanyah Sans","ثمانية سانس",Tahoma,sans-serif;max-width:860px;margin:0 auto;border:1px solid #d4dde0;border-radius:14px;overflow:hidden;font-size:14px;line-height:1.6}
.bf .hd{background:var(--hd);color:#fff;border-radius:0 0 2.2rem 2.2rem;padding:1.2rem 1.4rem 2rem;border-top:6px solid;border-image:linear-gradient(90deg,var(--bl),var(--gr)) 1}
.bf .hd-in{display:flex;align-items:center;justify-content:center;gap:1rem;flex-wrap:wrap}
.bf .hd-txt{display:flex;flex-direction:column;text-align:right}.bf .hd-txt b{font-weight:700}.bf .hd-txt span{color:#5fd1ad;font-weight:700}
.bf .hd-sep{width:1px;align-self:stretch;background:#3f7a87}.bf .hd img{max-height:3rem;max-width:8rem;filter:brightness(0) invert(1)}
.bf .pill{width:fit-content;max-width:calc(100% - 2rem);margin:-1.05rem 2rem 0 auto;position:relative;background:var(--hd);color:#fff;border:1px solid var(--bl);border-radius:.6rem;padding:.25rem 1.2rem;font-weight:700}
.bf .body{padding:1rem 1.3rem;display:flex;flex-direction:column;gap:.8rem}
.bf .secret{text-align:center;font-weight:700;font-size:1.2rem;text-decoration:underline;color:#b42335}
.bf .ttl{text-align:center;font-size:1.45rem;font-weight:700;text-decoration:underline;text-underline-offset:.35em}
.bf h3{margin:.2rem 0 0;font-size:1rem;font-weight:700;text-decoration:underline}.bf h4{margin:0 0 .4rem;font-weight:700;text-align:center}
.bf .para{margin:0;white-space:pre-line;text-align:justify}
.bf .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:.55rem 1.3rem}.bf .row.one{grid-template-columns:1fr}
.bf .f{display:flex;align-items:flex-end;gap:.45rem;min-width:0}.bf .f.full{grid-column:1/-1}.bf .f.ta{flex-direction:column;align-items:stretch}
.bf .f>span{font-weight:700;font-size:.88rem;flex:none;max-width:62%}
.bf .fld{flex:1;min-width:0;width:100%;font:inherit;color:inherit;background:transparent;border:0;border-bottom:1.5px dotted var(--line);padding:.15rem .35rem;outline-color:var(--bl)}
.bf select.fld{appearance:none;-webkit-appearance:none;cursor:pointer;padding-left:4px;border-radius:0}.bf select.fld.auto{background-color:var(--auto)}.bf td select.fld{font-size:.78rem}.bf td select.fld:hover,.bf td select.fld:focus{background-color:#eef4fa}
.bf textarea.fld{border:1.5px dotted var(--line);resize:vertical}.bf .fld.auto{background:var(--auto)}
.bf .sec{display:grid;grid-template-columns:5rem minmax(0,1fr);border:2.5px solid var(--line)}.bf .sec+.sec{border-top-width:0}
.bf .sl{background:var(--bl);color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;text-align:center;padding:.4rem}
.bf .sb{padding:.7rem;display:flex;flex-direction:column;gap:.6rem;min-width:0}
.bf .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:.7rem}.bf .sec .col{background:var(--gy);padding:.6rem}
.bf .tw{overflow-x:auto;border:2px solid var(--line)}.bf table{border-collapse:collapse;width:100%;min-width:600px}
.bf th{background:var(--bl);color:#fff;font-weight:700;font-size:.8rem;padding:.35rem;border:1px solid var(--line)}
.bf td{border:1px solid var(--line);padding:0;height:2.1rem}.bf td.num{text-align:center;width:2.3rem}.bf td.st{background:var(--gy);font-size:.8rem;padding:.2rem .4rem}.bf td.tot{text-align:center;font-weight:700;width:4rem}
.bf td .fld{border:0;height:100%}.bf .c5{display:flex;justify-content:center;gap:.4rem}.bf .c5 label{display:flex;flex-direction:column;align-items:center;font-size:.7rem}
.bf .ln{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:.4rem;counter-reset:l}.bf .ln li{counter-increment:l;display:flex;gap:.4rem;align-items:flex-end}.bf .ln li::before{content:counter(l) "."}
.bf .chk{display:flex;gap:.4rem 1.1rem;flex-wrap:wrap;align-items:center}.bf .chk label{display:flex;align-items:center;gap:.3rem}.bf .chk .fld{width:11rem;flex:none}
.bf .note{font-size:.88rem}.bf .note b{text-decoration:underline}.bf .note ol{margin:.2rem 0 0;padding-inline-start:1.4rem;color:#b42335}
.bf .qrline{display:flex;gap:.8rem;align-items:center;font-size:.85rem}.bf .qrline img,.bf .qrbox{width:4.6rem;height:4.6rem;flex:none}.bf .qrbox{border:2px dashed #9fb2b8;display:grid;place-items:center;font-size:.65rem;text-align:center}
.bf .ft{border-radius:1.2rem 1.2rem 0 0;background:linear-gradient(90deg,var(--bl),var(--gr));color:#fff;text-align:center;padding:.6rem;font-weight:700}
@media (max-width:520px){.bf .body{padding:.8rem}.bf .sec{grid-template-columns:3.4rem minmax(0,1fr)}.bf .ttl{font-size:1.2rem}}
`;

const MANAGE = [
  "main_admin",
  "principal",
  "vice_principal",
  "counselor",
  "teacher",
  "administrative_staff",
  "activity_leader",
];
const todayIso = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());

export function BehaviorFormsView({
  userId,
  schoolId,
  roles,
  watchOnly = false,
  initialTeacherId = "",
  initialStudentId = "",
}: {
  userId?: string | undefined;
  schoolId?: string | undefined;
  roles: string[];
  watchOnly?: boolean;
  initialTeacherId?: string;
  initialStudentId?: string;
}) {
  const qc = useQueryClient();
  const isAdmin = roles.includes("main_admin");
  const canFill = roles.some((r) => MANAGE.includes(r));
  const head = useQuery({ queryKey: ["letterhead"], queryFn: getLetterhead });
  const dir = useQuery({
    queryKey: ["behavior-forms-directory"],
    queryFn: getBehaviorFormsDirectory,
  });
  const lookups = useQuery({
    queryKey: ["behavior-form-lookups"],
    queryFn: getBehaviorFormLookups,
  });
  const periodCount = 7;
  const [formId, setFormId] = useState<BehaviorFormId>(watchOnly ? "watch" : "commit");
  const [grade, setGrade] = useState("all");
  const [cls, setCls] = useState("all");
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState(initialStudentId);
  const [teacherId, setTeacherId] = useState(
    initialTeacherId || (roles.includes("teacher") ? (userId ?? "") : ""),
  );
  const [overrides, setOverrides] = useState<Partial<FormStudentInfo>>({});
  const [values, setValues] = useState<FormValues>({});
  const [entryId, setEntryId] = useState<string | null>(null);
  const [watchPage, setWatchPage] = useState(0);
  const [entryDate, setEntryDate] = useState(todayIso());
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState({ counselor: "", link: "", year: "" });

  useEffect(() => {
    if (head.data)
      setSettings({
        counselor: head.data.counselorName ?? "",
        link: head.data.rulesUrl ?? "",
        year: head.data.academicYear ?? "",
      });
  }, [head.data]);

  const hijri = useMemo(() => getUmAlQuraHijri(), []);
  const school: FormSchoolInfo = {
    edara: head.data?.educationDirectorate ?? "",
    school: head.data?.schoolName ?? "",
    year: "",
    principal: head.data?.principalName ?? "",
    agent: head.data?.vicePrincipalName ?? "",
    counselor: head.data?.counselorName ?? "",
    link: head.data?.rulesUrl ?? "",
    logo: head.data?.ministryLogoUrl ?? ministryLogo.url,
  };
  useEffect(() => {
    QRCode.toDataURL(school.link || " ", {
      width: 148,
      margin: 1,
      color: { dark: "#0d3b49", light: "#ffffff" },
    })
      .then((u) => setQr(school.link ? u : null))
      .catch(() => setQr(null));
  }, [school.link]);

  const all = dir.data ?? [];
  const grades = useMemo(() => [...new Set(all.map((s) => s.gradeName).filter(Boolean))], [all]);
  const classes = useMemo(
    () => [
      ...new Set(
        all
          .filter((s) => grade === "all" || s.gradeName === grade)
          .map((s) => s.className)
          .filter(Boolean),
      ),
    ],
    [all, grade],
  );
  const list = all.filter(
    (s) =>
      (grade === "all" || s.gradeName === grade) &&
      (cls === "all" || s.className === cls) &&
      (!search.trim() || s.name.includes(search.trim())),
  );
  const base = all.find((s) => s.id === studentId);
  const student: FormStudentInfo = { ...(base ?? emptyStudentInfo()), ...overrides };
  const form = BEHAVIOR_FORMS.find((f) => f.id === formId) ?? BEHAVIOR_FORMS[0];

  const violations = useQuery({
    queryKey: ["behavior-forms-violations", studentId],
    queryFn: () => getStudentViolationsForForms(studentId),
    enabled: Boolean(studentId),
  });
  const entries = useQuery({
    queryKey: ["behavior-form-entries", studentId],
    queryFn: () => getBehaviorFormEntries(studentId || null),
    enabled: canFill,
  });
  const register = useQuery({
    queryKey: ["behavior-form-entries", "all"],
    queryFn: () => getBehaviorFormEntries(null),
    enabled: canFill,
  });
  const isStudentWatch = formId === "watch" && Boolean(studentId) && Boolean(teacherId);
  const cases = useQuery({
    queryKey: ["behavior-forms-cases", studentId, teacherId],
    queryFn: () => getStudentCasesForForms(studentId, teacherId),
    enabled: isStudentWatch,
    refetchOnWindowFocus: true,
  });
  const studentWatchEntry =
    (entries.data ?? []).find(
      (e) => e.formId === "watch" && e.studentId === studentId && e.teacherId === teacherId,
    ) ?? null;
  const casesSig =
    isStudentWatch && cases.data && entries.data
      ? `${studentId}|${teacherId}|${cases.dataUpdatedAt}|${studentWatchEntry?.id ?? ""}|${studentWatchEntry?.updatedAt ?? ""}`
      : "";
  useEffect(() => {
    if (!casesSig || !cases.data || !base) return;
    const saved = studentWatchEntry?.fieldValues ?? {};
    setValues((prev) => {
      const keep: FormValues = {};
      for (const [k, v] of Object.entries({ ...saved, ...prev }))
        if (
          !k.startsWith("b1t") &&
          !k.startsWith("__case") &&
          k !== "b0.0" &&
          k !== "b0.1" &&
          k !== "b0.2"
        )
          keep[k] = v;
      const name =
        cases.data.find((r) => r.teacherId === teacherId)?.teacherName ||
        lookups.data?.teacherPeople.find((t) => t.id === teacherId)?.name ||
        "";
      return {
        ...keep,
        ...teacherStudentWatchValues(base.name, teacherId, name, cases.data, {
          ...saved,
          ...captureCaseManualEdits(prev),
        }),
      };
    });
    setEntryId(studentWatchEntry?.id ?? null);
    if (studentWatchEntry) setEntryDate(studentWatchEntry.entryDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casesSig]);
  const [regForm, setRegForm] = useState("all");
  const [regTeacher, setRegTeacher] = useState("all");
  const [regSearch, setRegSearch] = useState("");
  function openEntry(e: SavedBehaviorFormEntry) {
    if (e.formId === "watch" && !e.teacherId) {
      toast.info("هذه نسخة سابقة؛ اختر المعلم والطالب لفتح نموذج الرصد المستقل");
      return;
    }
    setFormId(e.formId);
    setStudentId(e.studentId ?? "");
    setOverrides({});
    if (e.formId === "watch") setTeacherId(e.teacherId ?? "");
    setValues(e.fieldValues);
    setEntryId(e.id);
    setEntryDate(e.entryDate);
    setWatchPage(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newForm() {
    setValues({});
    setEntryId(null);
    setEntryDate(todayIso());
    setWatchPage(0);
  }
  function pickStudent(id: string) {
    setStudentId(id);
    setOverrides({});
    newForm();
  }
  function pickForm(id: BehaviorFormId) {
    setFormId(id);
    newForm();
  }

  const auto = (src: string) => resolveAutoValue(src, school, student, hijri.formatted);
  const val = (key: string, src: string) => {
    const v = values[key];
    return typeof v === "string" ? v : auto(src);
  };
  function setText(key: string, src: string, text: string) {
    setValues((prev) => {
      const next = { ...prev };
      if (src && text === auto(src)) delete next[key];
      else next[key] = text;
      return next;
    });
  }
  const setFlag = (key: string, v: string | boolean) => setValues((p) => ({ ...p, [key]: v }));

  const degreeKeys = useMemo(() => {
    const keys: string[] = [];
    const walk = (blocks: FormBlock[], prefix: string) =>
      blocks.forEach((x, i) => {
        const k = `${prefix}${i}`;
        x.f?.forEach((f, j) => {
          if (f[0].includes("درج")) keys.push(`${k}.${j}`);
        });
        if (x.b) walk(x.b, `${k}s`);
      });
    walk(form?.b ?? [], "b");
    return keys;
  }, [form]);
  const recentDays = useMemo(() => {
    const out: string[] = [];
    const d = new Date();
    for (let i = 0; out.length < 15 && i < 30; i += 1) {
      const day = new Date(d.getTime() - i * 86400000);
      const wd = day.getUTCDay();
      if (wd === 5 || wd === 6) continue;
      out.push(`${formatArabicWeekday(day.toISOString())} / ${getUmAlQuraHijri(day).formatted}`);
    }
    return out;
  }, []);
  const violationDegree = (name: string) =>
    lookups.data?.violations.find((t) => t.name === name)?.degree ?? null;

  function optionsFor(kind: SmartList, degreeLabel: string): { label?: string; items: string[] }[] {
    const L = lookups.data;
    switch (kind) {
      case "students":
        return [{ items: (grade === "all" && cls === "all" ? all : list).map((s) => s.name) }];
      case "teachers":
        return [{ items: L?.teachers.length ? L.teachers : (L?.staff ?? []) }];
      case "staff":
        return [{ items: L?.staff ?? [] }];
      case "subjects":
        return [{ items: L?.subjects ?? [] }];
      case "classes":
        return [{ items: [...new Set(all.map((s) => s.grade).filter(Boolean))] }];
      case "violations": {
        const n = degreeNumberFromLabel(degreeLabel);
        return (n ? [n, ...[1, 2, 3, 4, 5].filter((d) => d !== n)] : [1, 2, 3, 4, 5])
          .map((d) => ({
            label: `الدرجة ${formatViolationDegree(d)}`,
            items: (L?.violations ?? []).filter((t) => t.degree === d).map((t) => t.name),
          }))
          .filter((g) => g.items.length);
      }
      case "periods":
        return [{ items: PERIOD_OPTIONS(periodCount) }];
      case "actions":
        return [{ items: actionsForDegree(degreeLabel) }];
      case "recentDays":
        return [{ items: recentDays }];
      default:
        return [{ items: STATIC_LISTS[kind] ?? [] }];
    }
  }

  function pick(
    k: string,
    src: string,
    list: SmartList,
    value: string,
    degKey: string | undefined,
    label: string,
    bare: boolean,
  ) {
    let next = value;
    if (value === "__other") {
      const typed = window.prompt(label || "اكتب القيمة", val(k, src));
      if (typed === null) return;
      next = typed;
    }
    if (list === "students" && !bare && src === "stu.name") {
      const found = all.find((s) => s.name === next);
      if (found) {
        setStudentId(found.id);
        setOverrides({});
        setValues((p) => {
          const c = { ...p };
          delete c[k];
          return c;
        });
        return;
      }
    }
    setText(k, src, next);
    if (list === "violations" && degKey) {
      const d = violationDegree(next);
      if (d) setValues((p) => ({ ...p, [degKey]: formatViolationDegree(d) }));
    }
  }

  function Field({
    k,
    label,
    src,
    flags = "",
    bare = false,
    list: useList = false,
    hint = "",
    degKey,
  }: {
    k: string;
    label: string;
    src: string;
    flags?: string;
    bare?: boolean;
    list?: boolean;
    hint?: string;
    degKey?: string | undefined;
  }) {
    const v = val(k, src);
    const isAuto = Boolean(src) && typeof values[k] !== "string" && v !== "";
    const cn = `fld${isAuto ? " auto" : ""}`;
    const smart = flags.includes("ta")
      ? undefined
      : useList
        ? "students"
        : smartListFor(label || hint, src);
    const linked =
      isStudentWatch &&
      (k === "b0.0" || k === "b0.1" || k === "b0.2" || (/^b1t\d+_/.test(k) && !/_(5|6)$/.test(k)));
    if (linked) {
      const input = <span className={`${cn} block whitespace-pre-wrap`}>{v || "—"}</span>;
      return bare ? (
        input
      ) : (
        <div className={`f ${flags}`}>
          <span>{label}</span>
          {input}
        </div>
      );
    }
    let input;
    if (smart) {
      const dk = degKey ?? degreeKeys.find((key) => val(key, "")) ?? degreeKeys[0];
      const groups = optionsFor(smart, dk ? val(dk, "") : "");
      const known = groups.some((g) => g.items.includes(v));
      input = (
        <select
          className={`${cn} sel`}
          value={v}
          onChange={(e) => pick(k, src, smart, e.target.value, dk, label || hint, bare)}
          aria-label={label || hint || k}
        >
          <option value="">{bare ? "" : "اختر ▾"}</option>
          {v && !known && <option value={v}>{v}</option>}
          {groups.map((g, gi) =>
            g.label ? (
              <optgroup key={gi} label={g.label}>
                {g.items.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </optgroup>
            ) : (
              g.items.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))
            ),
          )}
          <option value="__other">✎ كتابة يدوية…</option>
        </select>
      );
    } else {
      input = flags.includes("ta") ? (
        <textarea
          className={cn}
          rows={2}
          defaultValue={v}
          key={`${k}:${v}`}
          onBlur={(e) => setText(k, src, e.target.value)}
          aria-label={label || k}
        />
      ) : (
        <input
          className={cn}
          defaultValue={v}
          key={`${k}:${v}`}
          onBlur={(e) => setText(k, src, e.target.value)}
          aria-label={label || k}
        />
      );
    }
    if (bare) return input;
    return (
      <label className={`f ${flags}`}>
        <span>{label}</span>
        {input}
      </label>
    );
  }

  function Table({ T, k }: { T: TableSpec; k: string }) {
    const degCol = T.head.findIndex((h) => h.includes("درجة"));
    const total = tableRowCount(T, k, values);
    const start =
      formId === "watch" ? Math.min(watchPage, Math.max(0, Math.ceil(total / 20) - 1)) * 20 : 0;
    const count = formId === "watch" ? Math.min(20, total - start) : total;
    return (
      <div className="tw">
        <table>
          <thead>
            <tr>
              {T.head.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: count }, (_, index) => {
              const r = start + index;
              return (
                <tr key={r}>
                  {T.cols.map((col, c) => {
                    const fx = T.fx?.[r]?.[c];
                    const key = `${k}t${r}_${c}`;
                    if (fx?.s)
                      return (
                        <td key={c} className="st">
                          {fx.s}
                        </td>
                      );
                    if (col === "n")
                      return (
                        <td key={c} className="num">
                          {r + 1}
                        </td>
                      );
                    if (col === "chk5")
                      return (
                        <td key={c}>
                          <span className="c5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <label key={n}>
                                <input
                                  type="checkbox"
                                  checked={values[`${key}_${n}`] === true}
                                  onChange={(e) => setFlag(`${key}_${n}`, e.target.checked)}
                                />
                                <i>{n}</i>
                              </label>
                            ))}
                          </span>
                        </td>
                      );
                    if (col === "tot")
                      return (
                        <td key={c} className="tot">
                          {countRowChecks(values, k, r, T.cols.length) || ""}
                        </td>
                      );
                    return (
                      <td key={c}>
                        <Field
                          k={key}
                          label=""
                          hint={T.head[c] ?? ""}
                          src={fx?.src ?? ""}
                          bare
                          list={T.list === c}
                          degKey={degCol >= 0 ? `${k}t${r}_${degCol}` : undefined}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function Blocks({ blocks, prefix }: { blocks: FormBlock[]; prefix: string }) {
    return (
      <>
        {blocks.map((x, i) => {
          const k = `${prefix}${i}`;
          return (
            <div key={k} className="contents">
              {x.h && <h3>{x.h}</h3>}
              {x.p && <p className="para">{x.p}</p>}
              {x.f && (
                <div className="row">
                  {x.f.map((f, j) => {
                    const di = x.f?.findIndex((g) => g[0].includes("درج")) ?? -1;
                    return (
                      <Field
                        key={j}
                        k={`${k}.${j}`}
                        label={f[0]}
                        src={f[1]}
                        flags={f[2] ?? ""}
                        degKey={di >= 0 ? `${k}.${di}` : undefined}
                      />
                    );
                  })}
                </div>
              )}
              {x.cols && (
                <div className="cols">
                  {x.cols.map((c, j) => (
                    <div key={j} className="col">
                      {c.h && <h4>{c.h}</h4>}
                      <div className="row one">
                        {c.f.map((f, m) => (
                          <Field
                            key={m}
                            k={`${k}c${j}.${m}`}
                            label={f[0]}
                            src={f[1]}
                            flags={f[2] ?? ""}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {x.sec && x.b && (
                <div className="sec">
                  <div className="sl">{x.sec}</div>
                  <div className="sb">
                    <Blocks blocks={x.b} prefix={`${k}s`} />
                  </div>
                </div>
              )}
              {x.lines && (
                <ol className="ln">
                  {Array.from({ length: x.lines }, (_, n) => (
                    <li key={n}>
                      <Field
                        k={`${k}l${n}`}
                        label=""
                        hint={formId === "notice" ? "الإجراء" : ""}
                        src=""
                        bare
                      />
                    </li>
                  ))}
                </ol>
              )}
              {x.chk && (
                <div className="chk">
                  <b>{x.chk.l}</b>
                  {x.chk.o.map((o, idx) => {
                    const t = typeof o === "string" ? o : o.t;
                    const radio = x.chk?.radio;
                    const key = radio ? k : `${k}o${idx}`;
                    const on = radio
                      ? String(values[key] ?? "") === String(idx)
                      : values[key] === true;
                    return (
                      <span key={idx} className="contents">
                        <label>
                          <input
                            type={radio ? "radio" : "checkbox"}
                            name={k}
                            checked={on}
                            onChange={(e) => setFlag(key, radio ? String(idx) : e.target.checked)}
                          />{" "}
                          {t}
                        </label>
                        {typeof o !== "string" && o.x && (
                          <Field k={`${k}x${idx}`} label="" src="" bare />
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
              {x.table && <Table T={x.table} k={k} />}
              {x.note && (
                <div className="note">
                  <b>ملحوظة :</b>
                  <ol>
                    {x.note.map((n, j) => (
                      <li key={j}>{n}</li>
                    ))}
                  </ol>
                </div>
              )}
              {x.qr && (
                <div className="qrline">
                  {qr ? (
                    <img src={qr} alt="رمز QR لقواعد السلوك" />
                  ) : (
                    <div className="qrbox">مساحة رمز QR</div>
                  )}
                  <div>
                    نأمل الاطلاع على قواعد السلوك والمواظبة لطلاب التعليم العام الإصدار الرابع من
                    خلال الباركود المرفق ....
                    {school.link && (
                      <>
                        <br />
                        <a href={school.link} target="_blank" rel="noopener noreferrer" dir="ltr">
                          {school.link}
                        </a>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </>
    );
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!schoolId || !userId || !form) throw new Error("تعذر تحديد المدرسة أو المستخدم");
      const teacherName =
        formId === "watch" && typeof values["b0.0"] === "string" ? values["b0.0"] : "";
      const summary = student.name
        ? `${form.t} — ${student.name}${teacherName ? ` — المعلم ${teacherName}` : ""}`
        : form.t;
      const snapshot = snapshotBehaviorFormValues(
        form,
        formId === "watch" ? captureCaseManualEdits(values) : values,
        auto,
      );
      const targetId =
        formId === "watch" && studentId ? (studentWatchEntry?.id ?? entryId) : entryId;
      const id = await saveBehaviorFormEntry({
        id: targetId,
        schoolId,
        studentId: studentId || null,
        teacherId: formId === "watch" ? teacherId : null,
        formId,
        entryDate,
        summary,
        fieldValues: snapshot,
        createdBy: userId,
      });
      setEntryId(id);
      await verifyBehaviorFormEntry(id, snapshot);
      return id;
    },
    onSuccess: (id) => {
      setEntryId(id);
      toast.success("تم حفظ النموذج");
      qc.invalidateQueries({ queryKey: ["behavior-form-entries"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذر الحفظ"),
  });
  const remove = useMutation({
    mutationFn: deleteBehaviorFormEntry,
    onSuccess: (_d, id) => {
      if (id === entryId) newForm();
      toast.success("تم حذف النسخة");
      qc.invalidateQueries({ queryKey: ["behavior-form-entries"] });
    },
    onError: () => toast.error("تعذر الحذف"),
  });
  const saveSettings = useMutation({
    mutationFn: async () => {
      const h = head.data;
      if (!h || !schoolId) throw new Error("لا توجد ترويسة");
      await saveLetterhead({
        schoolId,
        educationDirectorate: h.educationDirectorate,
        schoolName: h.schoolName,
        department: h.department,
        academicYear: settings.year,
        principalName: h.principalName,
        vicePrincipalName: h.vicePrincipalName,
        counselorName: settings.counselor,
        rulesUrl: settings.link,
      });
    },
    onSuccess: () => {
      toast.success("تم حفظ بيانات النماذج");
      qc.invalidateQueries({ queryKey: ["letterhead"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذر الحفظ"),
  });

  const renderOpts = () => {
    if (!form) throw new Error("النموذج غير موجود");
    return {
      form,
      school: { ...school, year: head.data?.academicYear ?? "" },
      student,
      values,
      todayHijri: hijri.formatted,
      qrDataUrl: qr,
    };
  };
  async function run(fn: typeof printBehaviorForm) {
    setBusy(true);
    try {
      await fn(renderOpts());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر التجهيز");
    } finally {
      setBusy(false);
    }
  }

  if (head.isLoading || dir.isLoading || !form) return <Loading />;
  const formEntries = (entries.data ?? []).filter(
    (e) => e.formId === formId && (formId !== "watch" || e.teacherId === teacherId),
  );
  const short = stripSchoolPrefix(school.school);

  return (
    <Module title={watchOnly ? "رصد السلوك المخالف" : "نماذج قواعد السلوك والمواظبة"} subtitle="">
      <style>{css}</style>
      <div className="space-y-4">
        {!watchOnly && isAdmin && (
          <details className="student-behavior-settings rounded-xl border bg-card p-3">
            <summary className="cursor-pointer font-bold">بيانات النماذج (للمدير)</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <Label>الموجه الطلابي</Label>
                <Input
                  value={settings.counselor}
                  onChange={(e) => setSettings({ ...settings, counselor: e.target.value })}
                />
              </div>
              <div>
                <Label>العام الدراسي الهجري (فارغ = تلقائي)</Label>
                <Input
                  value={settings.year}
                  placeholder={hijri.y}
                  onChange={(e) => setSettings({ ...settings, year: e.target.value })}
                />
              </div>
              <div>
                <Label>رابط قواعد السلوك (للباركود)</Label>
                <Input
                  dir="ltr"
                  type="url"
                  placeholder="https://"
                  value={settings.link}
                  onChange={(e) => setSettings({ ...settings, link: e.target.value })}
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              اسم الإدارة والمدرسة والمدير والوكيل والشعار تُؤخذ من ترويسة التقارير في الإعدادات.
            </p>
            <Button
              size="sm"
              className="mt-3"
              onClick={() => saveSettings.mutate()}
              disabled={saveSettings.isPending}
            >
              <Save className="size-4" /> حفظ
            </Button>
          </details>
        )}

        {!watchOnly && (
          <div className="student-behavior-filters grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-4">
            <div>
              <Label>الصف</Label>
              <select
                className="mt-1 h-10 w-full rounded-md border bg-background px-2"
                value={grade}
                onChange={(e) => {
                  setGrade(e.target.value);
                  setCls("all");
                }}
              >
                <option value="all">الكل</option>
                {grades.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>الفصل</Label>
              <select
                className="mt-1 h-10 w-full rounded-md border bg-background px-2"
                value={cls}
                onChange={(e) => setCls(e.target.value)}
              >
                <option value="all">الكل</option>
                {classes.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <Label>بحث بالاسم</Label>
              <Input
                className="mt-1"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="اكتب جزءًا من الاسم"
              />
            </div>
            <div>
              <Label>الطالب ({list.length})</Label>
              <select
                className="mt-1 h-10 w-full rounded-md border bg-background px-2"
                value={studentId}
                onChange={(e) => pickStudent(e.target.value)}
              >
                <option value="">— بدون طالب —</option>
                {list.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.grade}
                  </option>
                ))}
              </select>
            </div>
            {base && (
              <div className="grid gap-3 sm:col-span-4 sm:grid-cols-4">
                {(
                  [
                    ["guardian", "ولي الأمر"],
                    ["mobile", "الجوال"],
                    ["home", "هاتف المنزل"],
                    ["work", "جهة العمل"],
                    ["workphone", "هاتف العمل"],
                    ["other", "رقم آخر"],
                    ["dob", "تاريخ الميلاد"],
                    ["stage", "المرحلة"],
                  ] as const
                ).map(([k, l]) => (
                  <div key={k}>
                    <Label className="text-xs">{l}</Label>
                    <Input
                      className="mt-1"
                      value={student[k]}
                      onChange={(e) => setOverrides({ ...overrides, [k]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!watchOnly && (
          <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="النماذج">
            {BEHAVIOR_FORMS.map((f, i) => (
              <Button
                key={f.id}
                size="sm"
                variant={f.id === formId ? "default" : "outline"}
                className="shrink-0 rounded-full"
                onClick={() => pickForm(f.id)}
              >
                {i + 1}. {f.t.replace("نموذج ", "")}
              </Button>
            ))}
          </nav>
        )}

        {formId === "watch" && canFill && (
          <div className="student-behavior-watch-panel rounded-xl border bg-card p-3">
            {!watchOnly && (
              <div>
                <Label>المعلم صاحب النموذج</Label>
                <select
                  aria-label="المعلم صاحب النموذج"
                  className="mt-1 h-10 w-full rounded-md border bg-background px-2"
                  value={teacherId}
                  onChange={(e) => {
                    setTeacherId(e.target.value);
                    newForm();
                  }}
                >
                  <option value="">اختر المعلم</option>
                  {(lookups.data?.teacherPeople ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex flex-wrap gap-3 text-sm">
              <span>{student.name || "اختر الطالب"}</span>
              <Badge variant="secondary">
                {cases.isFetching ? "جارٍ التحديث…" : `${cases.data?.length ?? 0} مخالفات`}
              </Badge>
              {studentWatchEntry && <Badge>محفوظ</Badge>}
            </div>
          </div>
        )}

        {studentId &&
          (violations.data?.length ?? 0) > 0 &&
          !["watch", "commit", "agree", "invite", "committee"].includes(formId) && (
            <div className="rounded-xl border bg-card p-3">
              <p className="mb-2 flex items-center gap-2 text-sm font-bold">
                <Wand2 className="size-4" /> تعبئة من مخالفة مسجلة
              </p>
              <div className="flex flex-wrap gap-2">
                {(violations.data ?? []).slice(0, 8).map((v) => (
                  <Button
                    key={v.id}
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setValues((p) => ({
                        ...p,
                        ...applyViolationToForm(formId, v, student.name),
                      }));
                      toast.success("تمت التعبئة");
                    }}
                  >
                    {v.category}
                    {v.degree ? ` · الدرجة ${formatViolationDegree(v.degree)}` : ""} ·{" "}
                    {v.occurredAt.slice(0, 10)}
                  </Button>
                ))}
              </div>
            </div>
          )}

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            نموذج {BEHAVIOR_FORMS.indexOf(form) + 1} من {BEHAVIOR_FORMS.length}
          </Badge>
          {entryId && <Badge>نسخة محفوظة</Badge>}
          <Input
            type="date"
            className="w-40"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            aria-label="تاريخ النسخة"
          />
          {canFill && (
            <Button
              size="sm"
              onClick={() => save.mutate()}
              disabled={
                save.isPending || (formId === "watch" && (!isStudentWatch || cases.isFetching))
              }
            >
              <Save className="size-4" /> {entryId ? "حفظ التعديل" : "حفظ النموذج"}
            </Button>
          )}
          {formId !== "watch" && (
            <Button size="sm" variant="outline" onClick={newForm}>
              <FilePlus2 className="size-4" /> نسخة جديدة
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (isStudentWatch && cases.data)
                setValues(
                  teacherStudentWatchValues(
                    student.name,
                    teacherId,
                    String(values["b0.0"] ?? ""),
                    cases.data,
                  ),
                );
              else setValues({});
            }}
          >
            <Eraser className="size-4" /> مسح الحقول اليدوية
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || (formId === "watch" && (!isStudentWatch || cases.isFetching))}
            onClick={() => run(printBehaviorForm)}
          >
            <Printer className="size-4" /> طباعة
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || (formId === "watch" && (!isStudentWatch || cases.isFetching))}
            onClick={() => run(downloadBehaviorFormPdf)}
          >
            <FileDown className="size-4" /> PDF
          </Button>
        </div>

        {formId === "watch" && tableRowCount({ rows: 10 }, "b1", values) > 20 && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              size="sm"
              variant="outline"
              disabled={watchPage === 0}
              onClick={() => setWatchPage((p) => Math.max(0, p - 1))}
            >
              السابق
            </Button>
            <span className="text-sm">
              صفحة {watchPage + 1} من {Math.ceil(tableRowCount({ rows: 10 }, "b1", values) / 20)} ·{" "}
              {tableRowCount({ rows: 10 }, "b1", values)} سجل
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={(watchPage + 1) * 20 >= tableRowCount({ rows: 10 }, "b1", values)}
              onClick={() => setWatchPage((p) => p + 1)}
            >
              التالي
            </Button>
          </div>
        )}
        <article className="bf" dir="rtl">
          <header className="hd">
            <div className="hd-in">
              <div className="hd-txt">
                <b>{school.edara || "وزارة التعليم"}</b>
              </div>
              <div className="hd-sep" />
              <img src={school.logo} alt="شعار وزارة التعليم" />
            </div>
          </header>
          {short && <div className="pill">مدرسة: {short}</div>}
          <div className="body">
            {form.secret && <div className="secret">سري</div>}
            <div className="ttl">{form.t}</div>
            <Blocks blocks={form.b} prefix="b" />
          </div>
          <footer className="ft">
            نماذج قواعد السلوك والمواظبة للعام الدراسي{" "}
            {resolveHijriYearLabel(head.data?.academicYear ?? "")}هـ
          </footer>
        </article>

        {canFill && (
          <div className="rounded-xl border bg-card p-3">
            <p className="mb-2 font-bold">
              النسخ المحفوظة لهذا النموذج {student.name ? `— ${student.name}` : ""}
            </p>
            {formEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد نسخ محفوظة بعد.</p>
            ) : (
              <ul className="space-y-2">
                {formEntries.map((e) => (
                  <li
                    key={e.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm ${e.id === entryId ? "border-primary" : ""}`}
                  >
                    <span>
                      {e.entryDate} · {e.summary ?? ""} ·{" "}
                      <span className="text-muted-foreground">{e.createdByName}</span>
                    </span>
                    <span className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => openEntry(e)}>
                        فتح
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="حذف النسخة"
                        onClick={() => {
                          if (window.confirm("حذف هذه النسخة؟")) remove.mutate(e.id);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {!watchOnly && canFill && (
          <div className="rounded-xl border bg-card p-3">
            <p className="mb-2 font-bold">سجل النماذج المحفوظة ({(register.data ?? []).length})</p>
            <div className="mb-3 grid gap-2 sm:grid-cols-3">
              <select
                className="h-10 rounded-md border bg-background px-2"
                value={regForm}
                onChange={(e) => setRegForm(e.target.value)}
                aria-label="نوع النموذج"
              >
                <option value="all">كل النماذج</option>
                {BEHAVIOR_FORMS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.t}
                  </option>
                ))}
              </select>
              <Input
                value={regSearch}
                onChange={(e) => setRegSearch(e.target.value)}
                placeholder="بحث باسم الطالب أو المعلم أو المدخل"
              />
              <select
                className="h-10 rounded-md border bg-background px-2"
                aria-label="معلم السجل المحفوظ"
                value={regTeacher}
                onChange={(e) => setRegTeacher(e.target.value)}
              >
                <option value="all">كل المعلمين</option>
                {(lookups.data?.teacherPeople ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            {(() => {
              const q = regSearch.trim();
              const items = (register.data ?? []).filter(
                (e) =>
                  (regForm === "all" || e.formId === regForm) &&
                  (regTeacher === "all" ||
                    e.teacherId === regTeacher ||
                    e.fieldValues["__teacherId"] === regTeacher ||
                    (e.formId !== "watch" && e.createdBy === regTeacher)) &&
                  (!q ||
                    `${e.summary ?? ""} ${e.createdByName} ${Object.values(e.fieldValues).join(" ")}`.includes(
                      q,
                    )),
              );
              if (register.isLoading) return <Loading />;
              if (!items.length)
                return <p className="text-sm text-muted-foreground">لا توجد نسخ محفوظة مطابقة.</p>;
              return (
                <ul className="max-h-96 space-y-2 overflow-y-auto">
                  {items.map((e) => (
                    <li
                      key={e.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm ${e.id === entryId ? "border-primary" : ""}`}
                    >
                      <span>
                        {e.entryDate} ·{" "}
                        {e.summary ?? BEHAVIOR_FORMS.find((f) => f.id === e.formId)?.t} ·{" "}
                        <span className="text-muted-foreground">{e.createdByName}</span>
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => openEntry(e)}>
                        فتح
                      </Button>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </div>
        )}
      </div>
    </Module>
  );
}
