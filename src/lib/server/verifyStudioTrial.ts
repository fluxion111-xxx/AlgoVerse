import type { StudioTask } from "../labTasks/types";
import type { RuntimeTrial } from "../runtimeTrial";
import { readCamera } from "../labTasks/graphics";
import { validateProgramSource } from "../labTasks/studioInputs";
import { trainRegression } from "../labTasks/trainRegression";
import { syntaxTrial } from "../studios/syntax";
import { eventTrial } from "../studios/events";
import { validateStudioSql } from "../../../public/lab-runtime/sql-studio.mjs";
export async function verifyStudioTrial(
  task: StudioTask,
  trial: RuntimeTrial,
): Promise<RuntimeTrial | undefined> {
  const { source } = trial.parameters;
  if (typeof source !== "string") {
    if (task.id === "digital-full-adder") {
      const bits = ["A", "B", "Cin"].map((key) => trial.parameters[key]);
      if (!bits.every((bit) => bit === 0 || bit === 1)) throw Error("电路输入无效。");
      const { runFullAdder } = await import("../../components/experiments/runtime/full-adder.cjs");
      return runFullAdder(bits.join(""));
    }
    if (task.id === "postgres-query-plan" && typeof trial.parameters["查询上界"] === "number") return;
    throw Error("缺少实验输入。");
  }
  return verifyStudioSource(task, source, typeof trial.parameters.bits === "string" ? trial.parameters.bits : undefined);
}

export async function verifyStudioSource(
  task: StudioTask,
  source: string,
  bits?: string,
): Promise<RuntimeTrial | undefined> {
  switch (task.space) {
    case "circuits": {
      const { runCircuit } = await import("../../components/experiments/studios/runCircuit");
      return runCircuit(source, bits ?? "", task.id);
    }
    case "git": {
      const { runGit } = await import("../studios/git");
      return (await runGit(source)).trial;
    }
    case "learning":
      if (task.id === "train-xor-activation") {
        const {trainXor} = await import("../studios/xor");
        return trainXor(source).trial;
      }
      return trainRegression(source);
    case "compiler":
      if (task.id === "syntax-cyk-membership") {
        const {parseCyk} = await import("../studios/cyk");
        return parseCyk(source).trial;
      }
      return syntaxTrial(source);
    case "events":
      return eventTrial(source);
    case "programming":
      validateProgramSource(source);
      return;
    case "graphics":
      readCamera(source);
      return;
    case "database":
      validateStudioSql(source);
      return;
    default:
      throw Error("未知实验空间。");
  }
}
