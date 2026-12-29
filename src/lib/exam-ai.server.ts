/**
 * Server-only helper for calling the Lovable AI Gateway (Responses API).
 * Keep LOVABLE_API_KEY and prompts here — never import from client code.
 */

const LOVABLE_AIG_RUN_ID_HEADER = "X-Lovable-AIG-Run-ID";
const GATEWAY_BASE = "https://ai.gateway.lovable.dev";

/** Request-local fetch wrapper that reuses the gateway-issued run id. */
export function createLovableAiGatewayRunIdFetch(initialRunId?: string) {
  let runId = initialRunId?.trim() || undefined;
  return {
    getRunId: () => runId,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (runId && !headers.has(LOVABLE_AIG_RUN_ID_HEADER))
        headers.set(LOVABLE_AIG_RUN_ID_HEADER, runId);
      const response = await fetch(input, { ...init, headers });
      runId ??= response.headers.get(LOVABLE_AIG_RUN_ID_HEADER)?.trim() || undefined;
      return response;
    },
  };
}

async function readErrorBody(response: Response): Promise<string> {
  try {
    const body = await response.json();
    const message = body?.error?.message ?? body?.message ?? "";
    if (response.status === 402)
      return message || "انتهت أرصدة الذكاء الاصطناعي — يلزم إضافة أرصدة من الإعدادات للمتابعة";
    return message || `تعذر تنفيذ التحليل (رمز ${response.status})`;
  } catch {
    return `تعذر تنفيذ التحليل (رمز ${response.status})`;
  }
}

/** Accumulate the streamed Responses output text server-side. */
async function accumulateStreamedText(response: Response): Promise<string> {
  if (!response.body) throw new Error("لم يصل أي ناتج من خدمة التحليل");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let errorMessage = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const event = JSON.parse(payload);
        if (event.type === "response.output_text.delta") text += event.delta ?? "";
        else if (event.type === "response.failed")
          errorMessage = event.response?.error?.message ?? "فشل التحليل";
        else if (event.type === "error") errorMessage = event.message ?? "خطأ أثناء التحليل";
      } catch {
        /* أجزاء غير مكتملة — تُتجاهل */
      }
    }
  }
  if (errorMessage) throw new Error(errorMessage);
  return text;
}

/**
 * Streams a one-shot Responses call and resolves with the final text.
 * `openai/gpt-6-astra` requires reasoning (never none/minimal) and rejects
 * temperature / max_tokens — output size is constrained via the prompt only.
 */
export async function streamResponsesText(
  input: string,
  options?: { runId?: string; reasoningEffort?: "low" | "medium" | "high" },
): Promise<{ text: string; runId?: string }> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("مفتاح الذكاء الاصطناعي غير مهيأ على الخادم");
  const gateway = createLovableAiGatewayRunIdFetch(options?.runId);
  const reasoningEffort = options?.reasoningEffort ?? "low";
  const response = await gateway.fetch(`${GATEWAY_BASE}/v1/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model: "openai/gpt-6-astra",
      input,
      stream: true,
      store: false,
      reasoning: { effort: reasoningEffort, summary: "auto" },
      include: ["reasoning.encrypted_content"],
    }),
  });
  if (!response.ok) throw new Error(await readErrorBody(response));
  const text = await accumulateStreamedText(response);
  const runId = gateway.getRunId();
  return { text: text.trim(), ...(runId ? { runId } : {}) };
}
