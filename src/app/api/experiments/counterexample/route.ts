import type { NextRequest } from "next/server";
import {
  counterexampleHref,
  extractDynamicPayload,
  matchCounterexample,
  type CounterexamplePayload,
} from "@/lib/experiments/counterexamples";
import { currentLocalUser } from "@/lib/auth/local";
import { requestLibreChatTaskJson } from "@/lib/server/libreChatAI";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: {
    topicId?: string;
    prompt?: string;
    chosenOption?: string;
    wrongCode?: string;
    room?: string;
    useAI?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "无效请求" }, { status: 400 });
  }

  const promptText = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 1000) : "";
  const wrongCode = typeof body.wrongCode === "string" ? body.wrongCode.trim().slice(0, 4000) : "";
  const chosenOption = typeof body.chosenOption === "string" ? body.chosenOption.trim().slice(0, 300) : "";

  if (!promptText && !wrongCode && !body.topicId) {
    return Response.json({ error: "请输入错题描述、错误理解或错误代码。" }, { status: 400 });
  }

  const baseTemplate = matchCounterexample({
    topicId: body.topicId,
    prompt: `${promptText} ${chosenOption} ${wrongCode}`,
    room: body.room,
  });

  const extracted = extractDynamicPayload({
    prompt: promptText,
    wrongCode,
    room: body.room,
    fallback: baseTemplate.payload,
  });

  const space = extracted.spaceOverride ?? baseTemplate.space;
  const task = extracted.taskOverride ?? (extracted.spaceOverride ? undefined : baseTemplate.task);
  let payload: CounterexamplePayload | undefined = extracted.payload;
  let customTitle = extracted.isCustom ? `自定义反例验证 · ${baseTemplate.title}` : baseTemplate.title;
  let customSetup = extracted.isCustom
    ? `已根据你提供的${payload?.kind === "database" ? "SQL 语句" : payload?.kind === "program" ? `${payload.language.toUpperCase()} 代码` : "访问序列"}构造专属反例。进入实验室后会自动填入工作台，请运行并逐步修改参数对比结果。`
    : baseTemplate.counterexampleSetup;
  let customMisconception = promptText
    ? `针对你的疑问/误区「${promptText.slice(0, 90)}」：${baseTemplate.misconception}`
    : baseTemplate.misconception;
  let customExpected = baseTemplate.expectedObservation;
  let customTutorQuestion = promptText
    ? `我针对「${promptText.slice(0, 120)}」构造了反例实验并运行了当前参数/代码，请结合实验室实测输出帮我诊断错误原因并给出修改方向。`
    : baseTemplate.tutorQuestion;
  let mode: "curated" | "dynamic" | "ai" = extracted.isCustom ? "dynamic" : "curated";

  if (body.useAI) {
    try {
      const user = await currentLocalUser().catch(() => null);
      if (user) {
        const ai = await requestLibreChatTaskJson<{
          title?: string;
          misconception?: string;
          counterexampleSetup?: string;
          expectedObservation?: string;
          sql?: string;
          code?: string;
          language?: "python" | "c" | "cpp";
          references?: number[];
          frameCount?: number;
        }>({
          task: "experiment_diagnosis",
          instructions:
            '你是智算万象 AlgoVerse 的错题反例实验设计助教。请根据学生的错误答案或错误代码，构造一个具体、可在实验室内真实运行验证的反例场景，用简洁中文返回严格 JSON：{"title":"...","misconception":"...","counterexampleSetup":"...","expectedObservation":"...","sql":"可选SQL","code":"可选代码","language":"python|c|cpp","references":[1,2,3],"frameCount":3}。',
          input: {
            topicId: body.topicId,
            prompt: promptText,
            chosenOption,
            wrongCode: wrongCode.slice(0, 1200),
            targetLab: space,
          },
          maxTokens: 550,
          signal: request.signal,
          validate: (v) => {
            if (!v || typeof v !== "object" || Array.isArray(v)) return null;
            const o = v as Record<string, unknown>;
            if (typeof o.counterexampleSetup !== "string") return null;
            return {
              title: typeof o.title === "string" ? o.title.slice(0, 80) : undefined,
              misconception: typeof o.misconception === "string" ? o.misconception.slice(0, 260) : undefined,
              counterexampleSetup: o.counterexampleSetup.slice(0, 400),
              expectedObservation: typeof o.expectedObservation === "string" ? o.expectedObservation.slice(0, 300) : undefined,
              sql: typeof o.sql === "string" ? o.sql.slice(0, 1200) : undefined,
              code: typeof o.code === "string" ? o.code.slice(0, 2000) : undefined,
              language: o.language === "c" || o.language === "cpp" || o.language === "python" ? o.language : undefined,
              references: Array.isArray(o.references)
                ? o.references.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 99).slice(0, 48)
                : undefined,
              frameCount: typeof o.frameCount === "number" && o.frameCount >= 1 && o.frameCount <= 8 ? Math.round(o.frameCount) : undefined,
            };
          },
        });
        if (ai?.result) {
          mode = "ai";
          if (ai.result.title) customTitle = ai.result.title;
          if (ai.result.misconception) customMisconception = ai.result.misconception;
          if (ai.result.counterexampleSetup) customSetup = ai.result.counterexampleSetup;
          if (ai.result.expectedObservation) customExpected = ai.result.expectedObservation;
          if (space === "database" && ai.result.sql) {
            payload = { kind: "database", sql: ai.result.sql, altSql: payload?.kind === "database" ? payload.altSql : undefined, label: "AI 定制 SQL 反例" };
          } else if (space === "programming" && ai.result.code) {
            payload = { kind: "program", language: ai.result.language ?? "python", code: ai.result.code, label: "AI 定制代码反例" };
          } else if (space === "systems" && ai.result.references && ai.result.references.length >= 4) {
            payload = {
              kind: "paging",
              references: ai.result.references,
              frameCount: ai.result.frameCount ?? 3,
              altFrameCount: Math.min(8, (ai.result.frameCount ?? 3) + 1),
              label: "AI 定制页置换反例",
            };
          }
        }
      }
    } catch {
      // Fallback cleanly to deterministic dynamic / curated counterexample without failing.
    }
  }

  const finalTemplate = {
    ...baseTemplate,
    space,
    task,
    title: customTitle,
    misconception: customMisconception,
    counterexampleSetup: customSetup,
    expectedObservation: customExpected,
    tutorQuestion: customTutorQuestion,
    payload,
  };

  return Response.json({
    mode,
    template: finalTemplate,
    href: counterexampleHref(finalTemplate, { topicId: body.topicId, prompt: promptText }),
  });
}
