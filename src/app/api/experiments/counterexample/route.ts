import type { NextRequest } from "next/server";
import { counterexampleHref, matchCounterexample } from "@/lib/experiments/counterexamples";
import { currentLocalUser } from "@/lib/auth/local";
import { requestLibreChatTaskJson } from "@/lib/server/libreChatAI";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: { topicId?: string; prompt?: string; chosenOption?: string; wrongCode?: string; room?: string; useAI?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "无效请求" }, { status: 400 });
  }

  const template = matchCounterexample({
    topicId: body.topicId,
    prompt: `${body.prompt ?? ""} ${body.chosenOption ?? ""} ${body.wrongCode ?? ""}`,
    room: body.room,
  });

  let customSetup = template.counterexampleSetup;
  let customMisconception = template.misconception;
  let customExpected = template.expectedObservation;
  let mode: "curated" | "ai" = "curated";

  if (body.useAI) {
    try {
      const user = await currentLocalUser().catch(() => null);
      if (user) {
        const ai = await requestLibreChatTaskJson<{
          misconception?: string;
          counterexampleSetup?: string;
          expectedObservation?: string;
        }>({
          task: "experiment_diagnosis",
          instructions:
            "你是智算万象 AlgoVerse 的错题反例实验设计助教。请根据学生的错误答案或错误代码，构造一个具体、可在实验室内真实运行验证的反例场景，用简洁中文返回严格 JSON：{\"misconception\":\"...\",\"counterexampleSetup\":\"...\",\"expectedObservation\":\"...\"}。",
          input: {
            topicId: body.topicId,
            prompt: body.prompt,
            chosenOption: body.chosenOption,
            wrongCode: body.wrongCode?.slice(0, 1200),
            targetLab: template.space,
          },
          maxTokens: 450,
          signal: request.signal,
          validate: (v) => {
            if (!v || typeof v !== "object" || Array.isArray(v)) return null;
            const o = v as Record<string, unknown>;
            if (typeof o.counterexampleSetup !== "string") return null;
            return {
              misconception: typeof o.misconception === "string" ? o.misconception : undefined,
              counterexampleSetup: o.counterexampleSetup,
              expectedObservation: typeof o.expectedObservation === "string" ? o.expectedObservation : undefined,
            };
          },
        });
        if (ai?.result) {
          mode = "ai";
          if (ai.result.misconception) customMisconception = ai.result.misconception;
          if (ai.result.counterexampleSetup) customSetup = ai.result.counterexampleSetup;
          if (ai.result.expectedObservation) customExpected = ai.result.expectedObservation;
        }
      }
    } catch {
      // Fallback cleanly to deterministic curated counterexample.
    }
  }

  return Response.json({
    mode,
    template: {
      ...template,
      misconception: customMisconception,
      counterexampleSetup: customSetup,
      expectedObservation: customExpected,
    },
    href: counterexampleHref(template, { topicId: body.topicId, prompt: body.prompt }),
  });
}
