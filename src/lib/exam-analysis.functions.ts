import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { streamResponsesText } from "./exam-ai.server";

export type ExamAnalysisStudent = {
  name: string;
  score: number;
  maxScore: number;
  percent: number;
  level: string;
  comment: string;
  interventions: string[];
};

export type ExamAnalysisResult = {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  needsSupport: ExamAnalysisStudent[];
  generalInterventions: string[];
};

const analyzeInput = z.object({ examId: z.string().min(1) });

function extractJson(raw: string): Record<string, unknown> | null {
  let candidate = raw.trim();
  const fenced = candidate.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced?.[1]) candidate = fenced[1].trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export const analyzeExamWithAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => analyzeInput.parse(data))
  .handler(async ({ data, context }): Promise<ExamAnalysisResult> => {
    const sb = context.supabase;

    // RLS scopes the row: the exam's teacher or management only.
    const { data: exam, error: examError } = await sb
      .from("exams")
      .select(
        "id,title,exam_date,max_score,teacher_id,subjects(name),classes(name,grades(name)),profiles!exams_teacher_id_fkey(full_name)",
      )
      .eq("id", data.examId)
      .maybeSingle();
    if (examError || !exam)
      throw new Error("لم يتم العثور على الاختبار أو لا تملك صلاحية الوصول إليه");

    const { data: scores, error: scoresError } = await sb
      .from("exam_scores")
      .select("score,students(full_name)")
      .eq("exam_id", data.examId);
    if (scoresError) throw new Error("تعذر جلب درجات الاختبار");
    if (!scores?.length) throw new Error("لا توجد درجات مسجلة لهذا الاختبار بعد");

    const maxScore = exam.max_score;
    const rows = scores.map((row) => {
      const percent = Math.round((row.score * 100) / maxScore);
      return { name: row.students?.full_name ?? "طالب", score: row.score, percent };
    });
    const average = Math.round(rows.reduce((sum, row) => sum + row.percent, 0) / rows.length);

    const prompt = `أنت مستشار تربوي متخصص في المدارس الابتدائية السعودية. حلّل درجات اختبار صفّي وحدد الطلاب المحتاجين للدعم مع اقتراح تدخلات علاجية عملية وقابلة للتنفيذ داخل المدرسة، بلغة عربية واضحة وموجزة.

بيانات الاختبار:
- الاختبار: ${exam.title}
- المادة: ${exam.subjects?.name ?? "غير محددة"}
- الصف: ${exam.classes?.grades?.name ?? "غير محدد"} — الفصل: ${exam.classes?.name ?? "غير محدد"}
- الدرجة العظمى: ${maxScore} — التاريخ: ${exam.exam_date}
- عدد الطلاب: ${rows.length} — متوسط الإنجاز: ${average}%

درجات الطلاب (الاسم، الدرجة، نسبة الإنجاز):
${rows.map((row) => `- ${row.name}: ${row.score} من ${maxScore} (${row.percent}%)`).join("\n")}

قواعد التصنيف: أقل من 50% دعم عاجل، من 50% إلى أقل من 70% يحتاج دعمًا، 70% فأكثر لا يُدرج في قائمة الدعم.
اجعل كل تدخّل عبارة قصيرة واحدة محددة (مثل: خطة فردية أسبوعية، تدريبات إثرائية على جداول الضرب، ربط ولي الأمر).
لا تُخرج إلا JSON صالحًا بهذا الشكل تمامًا وبلا أي نص إضافي خارج JSON:
{"summary":"فقرة موجزة عن مستوى الفصل","strengths":["نقطة قوة"],"weaknesses":["نقطة ضعف"],"needsSupport":[{"name":"اسم الطالب كما ورد","percent":45,"level":"دعم عاجل أو يحتاج دعمًا","comment":"سبب الحاجة للدعم","interventions":["تدخل 1","تدخل 2"]}],"generalInterventions":["تدخل عام للفصل"]}`;

    const { text } = await streamResponsesText(prompt, { reasoningEffort: "low" });
    const parsed = extractJson(text);
    if (!parsed) {
      // ناتج غير متوقع: نعرضه كخلاصة نصية بدل الفشل التام
      return {
        summary: text || "لم يصل تحليل من خدمة الذكاء الاصطناعي، أعد المحاولة.",
        strengths: [],
        weaknesses: [],
        needsSupport: [],
        generalInterventions: [],
      };
    }

    const toList = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        : [];
    const byName = new Map(rows.map((row) => [row.name, row]));
    const rawSupport = Array.isArray(parsed["needsSupport"]) ? parsed["needsSupport"] : [];
    const needsSupport = rawSupport
      .map((raw): ExamAnalysisStudent | null => {
        if (!raw || typeof raw !== "object") return null;
        const item = raw as Record<string, unknown>;
        const name = typeof item["name"] === "string" ? item["name"] : "طالب";
        const known = byName.get(name);
        const percent =
          typeof item["percent"] === "number" ? item["percent"] : (known?.percent ?? 0);
        return {
          name,
          score: known?.score ?? Math.round((percent * maxScore) / 100),
          maxScore,
          percent,
          level:
            typeof item["level"] === "string"
              ? item["level"]
              : percent < 50
                ? "دعم عاجل"
                : "يحتاج دعمًا",
          comment: typeof item["comment"] === "string" ? item["comment"] : "",
          interventions: toList(item["interventions"]),
        };
      })
      .filter((item): item is ExamAnalysisStudent => Boolean(item));

    return {
      summary: typeof parsed["summary"] === "string" ? parsed["summary"] : "",
      strengths: toList(parsed["strengths"]),
      weaknesses: toList(parsed["weaknesses"]),
      needsSupport,
      generalInterventions: toList(parsed["generalInterventions"]),
    };
  });
