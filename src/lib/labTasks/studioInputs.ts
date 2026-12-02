import { parse } from "acorn";
import { validateProgramAst } from "../../../public/lab-runtime/code-language.mjs";

export function validateProgramSource(source: string): void {
  if (typeof source !== "string" || !source.trim() || source.length > 2048) throw new Error("代码限 1 至 2048 字。");
  validateProgramAst(source, parse(source, { ecmaVersion: 5 }));
}

export type TrainingInput = { samples: [number, number][]; trainCount: number; predictAt: number };

const bounded = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 10000;
export function parseTrainingSource(source: string): TrainingInput {
  if (typeof source !== "string" || source.length > 2048) throw new Error("数据上限为 2048 字。");
  let input: TrainingInput;
  try { input = JSON.parse(source); } catch { throw new Error("请检查 JSON 格式。"); }
  if (!input || typeof input !== "object" || Object.keys(input).sort().join() !== "predictAt,samples,trainCount") {
    throw new Error("需填写样本、分界和预测点。");
  }
  if (!Array.isArray(input.samples) || input.samples.length < 3 || input.samples.length > 48 ||
    !input.samples.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(bounded))) {
    throw new Error("需 3 至 48 组有限坐标。");
  }
  if (!Number.isInteger(input.trainCount) || input.trainCount < 2 || input.trainCount >= input.samples.length ||
    !bounded(input.predictAt)) throw new Error("至少训练两点，留出一点。");
  if (Math.abs(input.samples[1][0] - input.samples[0][0]) < 0.0001) throw new Error("前两点的横坐标需拉开。");
  return input;
}
