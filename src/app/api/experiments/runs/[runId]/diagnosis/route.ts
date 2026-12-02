import { aiErrorResponse, aiJson } from "@/lib/server/aiProvider";
import { expandSavedDiagnosis } from "@/lib/server/experimentAI";
import { getDiagnosis, getExperimentRun } from "@/lib/server/experimentRecords";

// Historical clients can still read an owner-scoped saved diagnosis.
export async function POST(_request: Request, { params }: { params: Promise<{ runId: string }> }) {
  try {
    const { runId } = await params;
    const run = await getExperimentRun(runId);
    if (!run) return aiJson({ status: "error", message: "找不到本轮实验。" }, 404);
    const diagnosis = await getDiagnosis(runId);
    if (diagnosis) return aiJson({ status: "ready", diagnosis: expandSavedDiagnosis(run, diagnosis) });
    return aiJson({ status: "error", message: "请在新工作台分析本轮。", href: "/experiments/runs/" + run.id }, 410);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
