import { SimpleLinearRegression } from "ml-regression-simple-linear";
import { parseTrainingSource } from "./studioInputs";
import type { RuntimeTrial } from "../runtimeTrial";

export function trainRegression(source: string): RuntimeTrial {
  const { samples, trainCount, predictAt } = parseTrainingSource(source);
  const holdout = samples.slice(trainCount);
  const steps: string[][] = [];
  let metrics: RuntimeTrial["metrics"] = {};
  for (let size = 2; size <= trainCount; size++) {
    const training = samples.slice(0, size);
    const xs = training.map(([x]) => x);
    const ys = training.map(([,y]) => y);
    // Center x to avoid loss of precision in the library's normal equation.
    const xOrigin = xs[0];
    const model = new SimpleLinearRegression(xs.map(x => x - xOrigin), ys);
    const predict = (x: number) => model.predict(x - xOrigin);
    function mse(rows: [number, number][]) {
      return rows.reduce((sum,[x,y]) => sum + (y - predict(x)) ** 2, 0) / rows.length;
    }
    const intercept = predict(0);
    const trainLoss = mse(training), testLoss = mse(holdout);
    const forecast = predict(predictAt);
    const observed = [model.slope, intercept, trainLoss, testLoss, forecast];
    if (!observed.every(Number.isFinite)) throw new Error("样本跨度过小，请拉开间距。");
    steps.push([size, ...observed].map(value => String(Number(value.toPrecision(12)))));
    metrics = { "斜率": model.slope, "截距": intercept, "训练均方误差": trainLoss, "留出均方误差": testLoss, "预测值": forecast };
  }
  return { parameters: { source, "训练样本": trainCount, "留出样本": holdout.length, "预测位置": predictAt }, metrics, steps,
    columns: ["训练数", "斜率", "截距", "训练误差", "留出误差", "预测值"], runtimeVersion: "ml-regression-simple-linear 3.0.1" };
}
