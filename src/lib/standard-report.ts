import type { ReportBlock, ReportDoc } from "@/lib/nafes-reports";
import type { StandardData, Cycle, Stage } from "@/lib/standard-assessments-data";
import { stageRoster } from "@/lib/standard-assessments-data";
import {
  CHECK_STATUSES,
  ISSUE_STATUSES,
  PARTICIPATION_STATUSES,
  PLAN_STATUSES,
  STANDARD_PHASES,
  checklistMetrics,
  compareStages,
  gregorian,
  hijri,
  participationMetrics,
  pct,
  primaryStages,
  scoreSummary,
  stageState,
} from "@/lib/standard-assessments";

export const STANDARD_REPORTS = [
  { id: "stage", label: "تقرير الاختبار الشامل", needsStage: true },
  { id: "participation", label: "كشف المشاركة والغياب", needsStage: true },
  { id: "remediation", label: "تقرير المعالجة التعليمية", needsStage: true },
  { id: "general", label: "التقرير العام والمقارنة", needsStage: false },
] as const;
export type StandardReportId = (typeof STANDARD_REPORTS)[number]["id"];
const label = <T extends Record<string, string>>(map: T, key: string) =>
  (map as Record<string, string>)[key] ?? key;
const delta = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${v} نقطة`);

/** Per-subject comparison of one round, on matched students only. */
export function roundComparison(data: StandardData, cycle: Cycle, round: number) {
  const [d, p, i] = primaryStages(
    data.stages.filter((s) => s.cycle_id === cycle.id),
    round,
  );
  const of = (s: Stage | null | undefined) =>
    s ? data.results.filter((r) => r.stage_id === s.id) : [];
  const mastery = Number(cycle.mastery_min);
  const keys = new Map<string, { subjectId: string; domain: string | undefined }>();
  for (const r of [...of(d), ...of(p), ...of(i)]) {
    keys.set(`${r.subject_id}|`, { subjectId: r.subject_id, domain: undefined });
    if (r.domain)
      keys.set(`${r.subject_id}|${r.domain}`, { subjectId: r.subject_id, domain: r.domain });
  }
  return [...keys.values()]
    .map((k) => {
      const sd = scoreSummary(of(d), mastery, k.subjectId, k.domain),
        sp = scoreSummary(of(p), mastery, k.subjectId, k.domain),
        si = scoreSummary(of(i), mastery, k.subjectId, k.domain);
      const latest = si.count ? si : sp.count ? sp : sd;
      return {
        ...k,
        subject: data.subjects.find((s) => s.id === k.subjectId)?.name ?? "—",
        diagnostic: sd.avg,
        progress: sp.avg,
        impact: si.avg,
        toProgress: compareStages(of(d), of(p), k.subjectId, k.domain),
        toImpact: compareStages(of(d), of(i), k.subjectId, k.domain),
        gap: latest.gap,
        needsSupport: latest.needsSupport,
      };
    })
    .sort(
      (a, b) =>
        a.subject.localeCompare(b.subject, "ar") ||
        (a.domain ?? "").localeCompare(b.domain ?? "", "ar"),
    );
}

export function buildStandardReport(
  id: StandardReportId,
  data: StandardData,
  cycle: Cycle,
  stage: Stage | null,
  today: string,
): ReportDoc {
  const mastery = Number(cycle.mastery_min);
  const base = (
    title: string,
    subtitle: string,
    meta: [string, string][],
    blocks: ReportBlock[],
  ): ReportDoc => ({
    title,
    subtitle,
    meta,
    blocks,
    settings: { masteryMin: mastery, supportBelow: 50, changePoints: 10 },
    unitLabel: "متابعة الاختبارات المعيارية",
    footNote: `جميع النسب محسوبة تلقائيًا من السجلات المحفوظة · حد الإتقان ${mastery}٪ · المقارنات للطلاب أنفسهم في المرحلتين فقط.`,
  });
  const name = (sid: string) => data.students.find((s) => s.id === sid)?.full_name ?? "—";
  const cls = (cid: string | null) => {
    const c = data.classes.find((x) => x.id === cid);
    return c ? `${c.gradeName} / ${c.name}` : "—";
  };
  const staff = (pid: string | null) =>
    data.staff.find((p) => p.id === pid)?.full_name ?? "غير محدد";
  const subject = (sid: string) => data.subjects.find((s) => s.id === sid)?.name ?? "—";
  const stages = data.stages
    .filter((s) => s.cycle_id === cycle.id)
    .sort((a, b) => a.sequence - b.sequence);

  if (id === "general") {
    const rounds = [
      ...new Set(stages.filter((s) => s.phase !== "cumulative").map((s) => s.round_number)),
    ].sort();
    return base(
      "التقرير العام لمتابعة الاختبارات المعيارية",
      cycle.title,
      [
        ["العام الدراسي", cycle.academic_year || "—"],
        ["عدد الاختبارات", String(stages.length)],
        ["حد الإتقان", `${mastery}٪`],
        ["الفصول المستهدفة", String(data.targets.filter((t) => t.cycle_id === cycle.id).length)],
      ],
      [
        {
          kind: "table",
          title: "الجدول الزمني والتنفيذ",
          head: [
            "م",
            "الاختبار",
            "التاريخ",
            "هجريًا",
            "الحالة",
            "المشاركة",
            "الغياب",
            "الاستعداد",
            "متوسط الأداء",
          ],
          rows: stages.map((s, n) => {
            const roster = stageRoster(data, cycle.id, s.id).map((x) => x.id);
            const rows = data.participation.filter((r) => r.stage_id === s.id);
            const m = participationMetrics(roster, rows);
            return [
              n + 1,
              s.title,
              gregorian(s.scheduled_on),
              hijri(s.scheduled_on),
              stageState(s.scheduled_on, m.targeted - m.pending, today),
              pct(m.participationPct),
              pct(m.absencePct),
              pct(checklistMetrics(data.checklist.filter((c) => c.stage_id === s.id)).pct),
              pct(
                scoreSummary(
                  data.results.filter((r) => r.stage_id === s.id),
                  mastery,
                ).avg,
              ),
            ];
          }),
        },
        ...rounds.map((r): ReportBlock => ({
          kind: "table",
          title: `مقارنة التشخيصي والتقدم والأثر — الحلقة ${r}`,
          head: [
            "المادة",
            "المجال",
            "التشخيصي",
            "التقدم",
            "الأثر",
            "التحسن حتى التقدم",
            "التحسن حتى الأثر",
            "الفجوة عن الإتقان",
          ],
          rows: roundComparison(data, cycle, r).map((x) => [
            x.subject,
            x.domain ?? "إجمالي المادة",
            pct(x.diagnostic),
            pct(x.progress),
            pct(x.impact),
            delta(x.toProgress.delta),
            delta(x.toImpact.delta),
            x.gap === null ? "—" : `${x.gap} نقطة`,
          ]),
          empty: "لم تُرصد نتائج هذه الحلقة بعد.",
        })),
        {
          kind: "text",
          title: "التوصيات",
          lines: cycle.recommendations
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
        },
      ],
    );
  }
  if (!stage) return base("تقرير الاختبار", "اختر الاختبار", [], []);
  const roster = stageRoster(data, cycle.id, stage.id);
  const part = data.participation.filter((r) => r.stage_id === stage.id);
  const by = new Map(part.map((r) => [r.student_id, r]));
  const m = participationMetrics(
    roster.map((s) => s.id),
    part,
  );
  const checks = data.checklist.filter((c) => c.stage_id === stage.id);
  const cm = checklistMetrics(checks);
  const issues = data.issues.filter((x) => x.stage_id === stage.id);
  const plans = data.plans.filter((x) => x.stage_id === stage.id);
  const results = data.results.filter((r) => r.stage_id === stage.id);
  const ev = (key: "checklist_id" | "issue_id" | "plan_id", rid: string) =>
    data.evidence.filter((e) => e[key] === rid).length;
  const meta: [string, string][] = [
    ["المرحلة", label(STANDARD_PHASES, stage.phase)],
    ["التاريخ", gregorian(stage.scheduled_on)],
    ["هجريًا", hijri(stage.scheduled_on)],
    ["الحالة", stageState(stage.scheduled_on, m.targeted - m.pending, today)],
  ];
  const kpis: ReportBlock = {
    kind: "kpis",
    items: [
      { label: "المستهدفون", value: String(m.targeted) },
      { label: "اختبروا", value: String(m.tested) },
      { label: "نسبة المشاركة", value: pct(m.participationPct) },
      { label: "الغائبون", value: String(m.absent) },
      { label: "نسبة الغياب", value: pct(m.absencePct) },
      { label: "لم يُرصد", value: String(m.pending) },
    ],
  };
  const classIds = [...new Set(roster.map((s) => s.class_id ?? ""))];
  const classTable: ReportBlock = {
    kind: "table",
    title: "المشاركة حسب الفصول",
    head: ["م", "الفصل", "المستهدفون", "اختبروا", "الغائبون", "لم يُرصد", "المشاركة", "الغياب"],
    rows: classIds.map((c, n) => {
      const x = participationMetrics(
        roster.filter((s) => s.class_id === c).map((s) => s.id),
        part,
      );
      return [
        n + 1,
        cls(c),
        x.targeted,
        x.tested,
        x.absent,
        x.pending,
        pct(x.participationPct),
        pct(x.absencePct),
      ];
    }),
  };
  const absentTable: ReportBlock = {
    kind: "table",
    title: "الغائبون واستكمال الاختبار",
    head: ["م", "الطالب", "الفصل", "الحالة", "سبب الغياب", "الإجراء المتخذ", "تاريخ الاستكمال"],
    rows: roster
      .filter((s) => ["absent", "makeup"].includes(by.get(s.id)?.status ?? ""))
      .map((s, n) => {
        const r = by.get(s.id);
        return [
          n + 1,
          s.full_name,
          cls(s.class_id),
          label(PARTICIPATION_STATUSES, r?.status ?? ""),
          r?.absence_reason ?? "",
          r?.action ?? "",
          r?.makeup_on ?? "—",
        ];
      }),
    empty: "لا يوجد غائبون مسجلون.",
  };
  const plansTable: ReportBlock = {
    kind: "table",
    title: "المعالجة التعليمية",
    head: [
      "م",
      "المهارة",
      "المادة",
      "المجال",
      "الطلاب",
      "المعلم المسؤول",
      "الإجراءات",
      "الحالة",
      "الشواهد",
    ],
    rows: plans.map((x, n) => [
      n + 1,
      x.skill,
      subject(x.subject_id),
      x.domain || "—",
      x.student_ids.length,
      staff(x.teacher_id),
      x.action,
      label(PLAN_STATUSES, x.status),
      ev("plan_id", x.id),
    ]),
    empty: "لم تُسجل معالجة تعليمية.",
  };
  if (id === "participation")
    return base("كشف المشاركة والغياب", stage.title, meta, [
      kpis,
      classTable,
      absentTable,
      {
        kind: "table",
        title: "كشف جميع الطلاب المستهدفين",
        head: ["م", "الطالب", "رقم الطالب", "الفصل", "الحالة"],
        rows: roster.map((s, n) => [
          n + 1,
          s.full_name,
          s.student_number,
          cls(s.class_id),
          label(PARTICIPATION_STATUSES, by.get(s.id)?.status ?? "pending"),
        ]),
      },
    ]);
  if (id === "remediation")
    return base("تقرير المعالجة التعليمية", stage.title, meta, [
      {
        kind: "kpis",
        items: [
          { label: "خطط المعالجة", value: String(plans.length) },
          { label: "المنفذة", value: String(plans.filter((x) => x.status === "done").length) },
          {
            label: "الطلاب المستهدفون",
            value: String(new Set(plans.flatMap((x) => x.student_ids)).size),
          },
        ],
      },
      plansTable,
      ...plans.map((x): ReportBlock => ({
        kind: "text",
        title: `طلاب معالجة: ${x.skill}`,
        lines: x.student_ids.map(name),
      })),
    ]);
  const combos = [...new Set(results.map((r) => `${r.subject_id}|${r.domain}`))].sort();
  return base("تقرير الاختبار المعياري", stage.title, meta, [
    kpis,
    {
      kind: "table",
      title: `الاستعداد والتنفيذ (${cm.done} من ${cm.total} — ${pct(cm.pct)})`,
      head: ["م", "الإجراء", "النوع", "الحالة", "المسؤول", "الشواهد", "ملاحظات"],
      rows: checks.map((c, n) => [
        n + 1,
        c.title,
        c.category === "preparation" ? "استعداد" : "تنفيذ",
        label(CHECK_STATUSES, c.status),
        staff(c.responsible_id),
        ev("checklist_id", c.id),
        c.notes,
      ]),
    },
    classTable,
    absentTable,
    {
      kind: "table",
      title: "المشكلات التقنية",
      head: [
        "م",
        "المشكلة",
        "النوع",
        "الطلاب المتأثرون",
        "الإجراء المتخذ",
        "حالة المعالجة",
        "المسؤول",
      ],
      rows: issues.map((x, n) => [
        n + 1,
        x.title,
        x.kind,
        x.student_ids.length,
        x.action,
        label(ISSUE_STATUSES, x.status),
        staff(x.responsible_id),
      ]),
      empty: "لا توجد مشكلات تقنية مسجلة.",
    },
    {
      kind: "table",
      title: "تحليل النتائج حسب المادة والمجال",
      head: [
        "م",
        "المادة",
        "المجال",
        "الطلاب",
        "المتوسط",
        "نسبة الإتقان",
        "يحتاجون دعمًا",
        "الفجوة",
      ],
      rows: combos.map((k, n) => {
        const [sid = "", dom = ""] = k.split("|");
        const x = scoreSummary(results, mastery, sid, dom);
        return [
          n + 1,
          subject(sid),
          dom || "إجمالي المادة",
          x.students,
          pct(x.avg),
          pct(x.masteryPct),
          x.needsSupport,
          x.gap === null ? "—" : `${x.gap} نقطة`,
        ];
      }),
      empty: "لم تُرصد نتائج هذا الاختبار بعد.",
    },
    {
      kind: "table",
      title: "تحليل النتائج حسب الفصول",
      head: ["م", "الفصل", "الطلاب", "المتوسط", "نسبة الإتقان"],
      rows: classIds
        .map((c, n) => {
          const x = scoreSummary(
            results.filter((r) => r.class_id === c),
            mastery,
          );
          return [n + 1, cls(c), x.students, pct(x.avg), pct(x.masteryPct)];
        })
        .filter((r) => r[2] !== 0),
      empty: "لم تُرصد نتائج هذا الاختبار بعد.",
    },
    plansTable,
    {
      kind: "text",
      title: "ملاحظات وتوصيات هذا الاختبار",
      lines: stage.notes
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    },
  ]);
}
