"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { TrainingPlot } from "@/components/experiments/studios/TrainingStudio";
import { learningTasks } from "@/lib/labTasks/learning";
import { trainRegression } from "@/lib/labTasks/trainRegression";
import type { TrainingInput } from "@/lib/labTasks/studioInputs";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./regression-workbench.css";

const copy = {
  zh: { title:"拟合一条直线", outlier:"远端样本怎样改变直线", intro:"改一个点，观察直线和预测值。", engine:"真实算法计算", sample:"选择样本",
    y:"样本纵坐标", count:"参与拟合的样本数", position:"预测位置", plot:"拟合图", curve:"误差曲线", train:"训练均方误差", test:"留出均方误差",
    slope:"斜率", predicted:"预测值", pin:"保存为基线", baseline:"基线", current:"当前", reset:"恢复示例" },
  en: { title:"Fit a line", outlier:"What changes when a distant point moves?", intro:"Move a point and watch the fit and prediction.", engine:"Algorithm computation", sample:"Select sample",
    y:"Sample Y coordinate", count:"Training sample count", position:"Predict at X", plot:"Fitted line", curve:"Error curves", train:"Training MSE", test:"Holdout MSE",
    slope:"Slope", predicted:"Prediction", pin:"Keep as baseline", baseline:"Baseline", current:"Current", reset:"Reset sample" },
};
const number = (value: unknown) => typeof value === "number" ? Number(value.toPrecision(4)) : "—";

export function RegressionWorkbench({ language, lesson, observation }: {
  language: RoomLanguage; lesson?: string; observation: RefObject<Record<string, string>>;
}) {
  const labels = copy[language];
  const initial = useMemo(() => JSON.parse((learningTasks.find(task => task.id === lesson) ?? learningTasks[0]).starter) as TrainingInput, [lesson]);
  const outlier = lesson === "train-influential-point";
  const title = outlier ? labels.outlier : labels.title;
  const [inputs, setInputs] = useState(initial);
  const [selected, setSelected] = useState(outlier ? 4 : 1);
  const [curve, setCurve] = useState(false);
  const [baseline, setBaseline] = useState<RuntimeTrial>();
  const [prediction, setPrediction] = useState("");
  const [feedback, setFeedback] = useState("");
  const trial = useMemo(() => trainRegression(JSON.stringify(inputs)), [inputs]);
  const metrics = [
    [labels.slope, "斜率"], [labels.predicted, "预测值"], [labels.train, "训练均方误差"], [labels.test, "留出均方误差"],
  ];
  const span = Math.max(2, ...initial.samples.map(([,y]) => Math.abs(y))) + 3;
  const updatePoint = (value: number) => setInputs({ ...inputs, samples: inputs.samples.map((point, index) => index === selected ? [point[0], value] : point) });
  useEffect(() => {
    observation.current = { problem: "linear regression", epoch: String(inputs.trainCount), lossTrain: String(trial.metrics["训练均方误差"]),
      lossTest: String(trial.metrics["留出均方误差"]), settings: JSON.stringify({ inputs, metrics: trial.metrics, prediction,
        baseline: baseline?.metrics, observedPlot: curve ? "training and holdout" : "fit" }) };
  }, [inputs, baseline, trial, prediction, curve, observation]);

  return <section className="regression-room" aria-label={title} data-regression-workbench>
    <section className="regression-stage">
      <p>{labels.engine} · ml.js</p><h2>{title}</h2><p>{labels.intro}</p>
      <div className="regression-tabs">
        <button type="button" aria-pressed={!curve} onClick={() => setCurve(false)}>{labels.plot}</button>
        <button type="button" aria-pressed={curve} onClick={() => setCurve(true)}>{labels.curve}</button>
      </div>
      <TrainingPlot trial={trial} curve={curve} en={language === "en"} selected={selected} />
      <dl className="regression-metrics">{metrics.map(([label, key]) => <div key={key} data-metric={key}>
        <dt>{label}</dt><dd><strong>{number(trial.metrics[key])}</strong>
          {baseline && <span>{labels.baseline} {number(baseline.metrics[key])}</span>}</dd>
      </div>)}</dl>
    </section>
    <aside className="regression-controls">
      <label>{labels.sample}<select value={selected} onChange={event => setSelected(Number(event.target.value))}>
        {inputs.samples.map(([x,y], index) => <option key={index} value={index}>#{index + 1} · ({x}, {y})</option>)}
      </select></label>
      <label>{labels.y} <output>{inputs.samples[selected][1]}</output><input aria-label={labels.y} type="range" min={-span} max={span} value={inputs.samples[selected][1]}
        onChange={event => updatePoint(Number(event.target.value))} /></label>
      <label>{labels.count} <output>{inputs.trainCount}</output><input type="range" min={2} max={inputs.samples.length - 1} value={inputs.trainCount}
        onChange={event => setInputs({ ...inputs, trainCount: Number(event.target.value) })} /></label>
      <label>{labels.position} <output>{inputs.predictAt}</output><input type="range" min={-10} max={20} value={inputs.predictAt}
        onChange={event => setInputs({ ...inputs, predictAt: Number(event.target.value) })} /></label>
      <label>{language === "en" ? "Your prediction" : "你的猜想"}<input type="text" maxLength={150} placeholder={language === "en" ? "Enter predicted value…" : "输入预期预测值…"} value={prediction} onChange={event => setPrediction(event.target.value)} /></label>
      {prediction.trim() && !Number.isNaN(Number(prediction.trim())) && typeof trial.metrics["预测值"] === "number" && (
        <small role="status">
          {language === "en"
            ? `Model prediction: ${number(trial.metrics["预测值"])} (diff ${number(Math.abs(Number(prediction.trim()) - trial.metrics["预测值"]))})`
            : `当前模型预测值：${number(trial.metrics["预测值"])}（偏差 ${number(Math.abs(Number(prediction.trim()) - trial.metrics["预测值"]))}）`}
        </small>
      )}
      <button type="button" onClick={() => { setBaseline(trial); setFeedback(language === "en" ? "Baseline saved." : "已保存当前拟合结果为基线。"); }}>
        {baseline ? (language === "en" ? "Baseline saved ✓ (Update)" : "已保存基线 ✓（点击更新）") : labels.pin}
      </button>
      {baseline && <button type="button" onClick={() => { setBaseline(undefined); setFeedback(language === "en" ? "Baseline cleared." : "已清除基线。"); }}>
        {language === "en" ? "Clear baseline" : "清除基线"}
      </button>}
      <button type="button" onClick={() => { setInputs(initial); setSelected(outlier ? 4 : 1); setBaseline(undefined); setPrediction(""); setFeedback(language === "en" ? "Reset to initial sample." : "已恢复初始示例。"); }}>{labels.reset}</button>
      {feedback && <small role="status">{feedback}</small>}
      <p><a href="/lab-runtime/licenses/training.txt" target="_blank" rel="noreferrer">ml.js · {language === "en" ? "Source and license" : "来源和许可"}</a></p>
    </aside>
  </section>;
}
