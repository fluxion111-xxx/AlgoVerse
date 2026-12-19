"use client";

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { knnEngine } from "@/lib/experiments/knn";
import { kMeansEngine } from "@/lib/experiments/kMeans";
import { gradientDescentEngine } from "@/lib/experiments/gradientDescent";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./model-workbench.css";

const colors = ["#9ec5b8", "#e1ab88", "#c2c68c", "#8cb6c9", "#e1b4aa"];
const labels = {
  en: { model:"Algorithm computation", knn:"Nearest-neighbor classification", clusters:"K-Means clustering", gradient:"Gradient descent",
    k:"Neighbors (K)", distance:"Distance", euclidean:"Euclidean", manhattan:"Manhattan", query:"Move the query point.", vote:"Votes", prediction:"Predicted class",
    center:"Starting center", move:"Move a starting center and recompute.", zero:"Initial state", step:"Iteration", loss:"Loss", lossLog:"Vertical scale: log(1 + loss)",
    learningRate:"Learning rate", start:"Starting position", trace:"Travel along the measured loss curve.", baseline:"Keep trace as baseline", clear:"Clear baseline",
    previous:"Previous", next:"Next", progress:"Step", reset:"Reset sample", converged:"Converged", limit:"Step budget reached", duplicate:"Choose a different center location." },
  zh: { model:"真实算法计算", knn:"KNN 分类", clusters:"K-Means 聚类", gradient:"梯度下降",
    k:"近邻数 K", distance:"距离度量", euclidean:"欧氏距离", manhattan:"曼哈顿距离", query:"移动待分类点，再看投票。", vote:"投票结果", prediction:"预测类别",
    center:"初始中心", move:"换个初始中心，再看分组。", zero:"初始状态", step:"轮次", loss:"损失", lossLog:"纵轴使用 log(1 + 损失)",
    learningRate:"学习率", start:"初始位置", trace:"沿损失曲线逐步查看。", baseline:"保留本轮作基线", clear:"清除基线",
    previous:"上一步", next:"下一步", progress:"步进位置", reset:"恢复示例", converged:"已收敛", limit:"达到步数上限", duplicate:"两个中心不能重合。" },
};
type Props = { language: RoomLanguage; observation: RefObject<Record<string, string>> };
type Labels = typeof labels.zh | typeof labels.en;
type Point = { x: number; y: number };

function Stage({ title, caption, name, graph, options, words }: {
  title: string; caption: string; name: string; graph: ReactNode; options: ReactNode; words: Labels;
}) {
  return <section className="model-workbench" aria-label={title} data-model-workbench={name}>
    <section className="model-stage"><p>{words.model}</p><h2>{title}</h2><p>{caption}</p>{graph}</section>
    <aside className="model-controls">{options}</aside>
  </section>;
}

function Step({ cursor, total, seek, words }: { cursor: number; total: number; seek: (value: number) => void; words: Labels }) {
  return <div className="model-step">
    <button type="button" disabled={cursor === 0} onClick={() => seek(cursor - 1)}>{words.previous}</button>
    <button type="button" disabled={cursor >= total} onClick={() => seek(cursor + 1)}>{words.next}</button>
    <input type="range" aria-label={words.progress} min={0} max={total} value={cursor} onChange={event => seek(Number(event.target.value))} />
    <output>{cursor} / {total}</output>
  </div>;
}

function AxisControl({ point, range, update }: { point: Point; range: readonly [number,number]; update: (point: Point) => void }) {
  return (["x", "y"] as const).map(axis => <label key={axis}>{axis.toUpperCase()} <output>{point[axis]}</output>
    <input aria-label={axis.toUpperCase()} type="range" min={range[0]} max={range[1]} value={point[axis]}
      onChange={event => update({ ...point, [axis]: Number(event.target.value) })} /></label>);
}

const knnSample = knnEngine.preset(0);
function Neighbors({ language, observation }: Props) {
  const words = labels[language];
  const [config, setConfig] = useState(knnSample);
  const [notice, setNotice] = useState("");
  const result = useMemo(() => knnEngine.run(config), [config]);
  const plot = ({x,y}: Point) => ({ x: 30 + 28 * x, y: 310 - 28 * y });
  const query = plot(config.query);
  useEffect(() => {
    observation.current = { problem: "nearest-neighbor classification", settings: JSON.stringify({ config, result }) };
  }, [config, result, observation]);
  return <Stage words={words} name="knn" title={words.knn} caption={words.query} graph={<>
    <svg className="model-scatter" viewBox="0 0 340 340" role="img" aria-label={words.knn}>
      {[0,2,4,6,8,10].map(i => <path key={i} d={`M30 ${310 - 28*i}h280 M${30 + 28*i} 30v280`} className="model-grid" />)}
      {result.neighbors.map(({ index }) => {
        const point = plot(config.samples[index]);
        return <line key={index} className="model-link" x1={query.x} y1={query.y} x2={point.x} y2={point.y}/>;
      })}
      {config.samples.map((sample, index) => {
        const point = plot(sample);
        return sample.label === "A" ? <circle key={index} cx={point.x} cy={point.y} r={6} fill={colors[0]} /> :
          <rect key={index} x={point.x-6} y={point.y-6} width={12} height={12} fill={colors[1]}/>;
      })}
      <circle cx={query.x} cy={query.y} r={9} className="model-query" />
    </svg>
    <p data-model-result>{words.prediction} <strong>{result.prediction}</strong> · {words.vote} A {result.votes.A} / B {result.votes.B}</p>
  </>} options={<>
    <AxisControl point={config.query} range={[0,10]} update={query => setConfig({ ...config, query })} />
    <label>{words.k}<select value={config.k} onChange={event => setConfig({ ...config, k:Number(event.target.value) })}>
      {config.samples.map((_,index) => <option key={index}>{index + 1}</option>)}</select></label>
    <label>{words.distance}<select aria-label={words.distance} value={config.metric} onChange={event => setConfig({ ...config, metric: event.target.value === "manhattan" ? "manhattan" : "euclidean" })}>
      <option value="euclidean">{words.euclidean}</option><option value="manhattan">{words.manhattan}</option></select></label>
    <button type="button" onClick={() => { setConfig(knnSample); setNotice(language === "en" ? "Reset to initial sample." : "已恢复初始示例。"); }}>{words.reset}</button>
    {notice && <small role="status">{notice}</small>}
  </>} />;
}

const clusterSample = {
  ...kMeansEngine.preset(0),
  points: [
    { x: -12, y: 8 }, { x: -10, y: 10 }, { x: -9, y: 6 }, { x: -13, y: 5 }, { x: -8, y: 9 }, { x: -11, y: 12 },
    { x: 10, y: 9 }, { x: 12, y: 7 }, { x: 8, y: 11 }, { x: 13, y: 10 }, { x: 9, y: 6 }, { x: 11, y: 12 },
    { x: -2, y: -9 }, { x: 1, y: -11 }, { x: 3, y: -8 }, { x: -4, y: -12 }, { x: 0, y: -7 }, { x: 2, y: -13 },
  ],
  initialCenters: [{ x: -4, y: 2 }, { x: 4, y: 1 }, { x: 0, y: -2 }],
};
function Clusters({ language, observation }: Props) {
  const words = labels[language];
  const [config, setConfig] = useState(clusterSample);
  const [selected, setSelected] = useState(0);
  const [cursor, setCursor] = useState(1);
  const [invalid, setInvalid] = useState(false);
  const [notice, setNotice] = useState("");
  const result = useMemo(() => kMeansEngine.run(config), [config]);
  const observed = result.steps[cursor-1];
  const centers = observed?.centers ?? config.initialCenters;
  const allPoints = [...config.points, ...centers, ...(observed?.previousCenters ?? [])];
  const rawMinX = Math.min(...allPoints.map(p => p.x));
  const rawMaxX = Math.max(...allPoints.map(p => p.x));
  const rawMinY = Math.min(...allPoints.map(p => p.y));
  const rawMaxY = Math.max(...allPoints.map(p => p.y));
  const padX = Math.max(1.5, (rawMaxX - rawMinX) * 0.2);
  const padY = Math.max(1.5, (rawMaxY - rawMinY) * 0.25);
  const minX = Math.floor(rawMinX - padX);
  const maxX = Math.ceil(rawMaxX + padX);
  const minY = Math.floor(rawMinY - padY);
  const maxY = Math.ceil(rawMaxY + padY);
  const spanX = Math.max(4, maxX - minX);
  const spanY = Math.max(4, maxY - minY);
  const left = 48, right = 442, top = 24, bottom = 278;
  const plot = ({ x, y }: Point) => ({
    x: left + ((x - minX) / spanX) * (right - left),
    y: bottom - ((y - minY) / spanY) * (bottom - top),
  });
  const xTicks = Array.from({ length: 5 }, (_, i) => Number((minX + (spanX * i) / 4).toFixed(1)));
  const yTicks = Array.from({ length: 5 }, (_, i) => Number((minY + (spanY * i) / 4).toFixed(1)));
  const origin = plot({ x: 0, y: 0 });
  const clusterCounts = centers.map((_, idx) =>
    observed ? observed.assignments.filter(g => g === idx).length : 0,
  );
  useEffect(() => {
    observation.current = { problem: "K-means clustering", epoch: String(cursor), lossTrain: String(observed?.loss ?? ""),
      settings: JSON.stringify({ config, visibleIteration: observed, converged: cursor === result.steps.length && result.converged }) };
  }, [config, observed, cursor, result, observation]);
  function move(point: Point) {
    const next = { ...config, initialCenters: config.initialCenters.map((center, i) => i === selected ? point : center) };
    if (kMeansEngine.validate(next)) { setConfig(next); setCursor(0); setInvalid(false); }
    else setInvalid(true);
  }
  return <Stage words={words} name="clusters" title={words.clusters} caption={words.move} graph={<>
    <svg className="model-scatter" viewBox="0 0 470 310" role="img" aria-label={words.clusters}>
      {xTicks.map((val, i) => {
        const px = plot({ x: val, y: minY }).x;
        return <g key={"x" + i}>
          <line x1={px} y1={top} x2={px} y2={bottom} className="model-grid" />
          <text x={px} y={bottom + 18} textAnchor="middle" className="model-tick">{val}</text>
        </g>;
      })}
      {yTicks.map((val, i) => {
        const py = plot({ x: minX, y: val }).y;
        return <g key={"y" + i}>
          <line x1={left} y1={py} x2={right} y2={py} className="model-grid" />
          <text x={left - 8} y={py + 4} textAnchor="end" className="model-tick">{val}</text>
        </g>;
      })}
      <rect x={left} y={top} width={right - left} height={bottom - top} className="model-axis" />
      {origin.x >= left && origin.x <= right && <line x1={origin.x} y1={top} x2={origin.x} y2={bottom} className="model-axis" />}
      {origin.y >= top && origin.y <= bottom && <line x1={left} y1={origin.y} x2={right} y2={origin.y} className="model-axis" />}
      {config.points.map((point, i) => {
        const p = plot(point), group = observed?.assignments[i];
        const end = group === undefined ? undefined : plot(centers[group]);
        return <g key={i}>
          {end && <line className="model-link" x1={p.x} y1={p.y} x2={end.x} y2={end.y} />}
          <circle cx={p.x} cy={p.y} r={6.5} fill={group === undefined ? "#d8dedb" : colors[group % colors.length]} stroke="#101412" strokeWidth="1.5" />
        </g>;
      })}
      {centers.map((center, i) => {
        const current = plot(center), previous = plot(observed?.previousCenters[i] ?? center);
        const col = colors[i % colors.length];
        return <g key={i}>
          <line x1={previous.x} y1={previous.y} x2={current.x} y2={current.y} stroke={col} strokeWidth="1.8" strokeDasharray="4 3" />
          <circle cx={current.x} cy={current.y} r={10} fill="#141716" stroke={col} strokeWidth="2.2" />
          <path d={`M${current.x - 5} ${current.y}h10 M${current.x} ${current.y - 5}v10`} stroke={col} strokeWidth="2" />
          <text x={current.x + 13} y={current.y - 8} fill={col} fontSize="11" fontWeight="600">C{i + 1}</text>
        </g>;
      })}
    </svg>
    <div className="model-legend">
      {centers.map((c, i) => (
        <span key={i} className="model-legend-item">
          <i className="model-legend-dot" style={{ background: colors[i % colors.length] }} />
          <span>{language === "en" ? `Cluster #${i + 1}` : `簇 #${i + 1}`} ({c.x.toFixed(1)}, {c.y.toFixed(1)}){observed ? ` · ${clusterCounts[i]} ${language === "en" ? "pts" : "点"}` : ""}</span>
        </span>
      ))}
    </div>
    <Step words={words} cursor={cursor} total={result.steps.length} seek={setCursor}/>
    <p data-model-result>{observed ? words.loss + " " + observed.loss.toFixed(2) : words.zero}
      {cursor === result.steps.length && ` · ${result.converged ? words.converged : words.limit}`}</p>
  </>} options={<>
    <label>{words.center}<select value={selected} onChange={event => setSelected(Number(event.target.value))}>
      {config.initialCenters.map((_, i) => <option key={i} value={i}>#{i+1}</option>)}</select></label>
    <AxisControl point={config.initialCenters[selected]} range={[-20,20]} update={move} />
    {invalid && <p role="alert">{words.duplicate}</p>}
    <button type="button" onClick={() => {setConfig(clusterSample); setCursor(1); setInvalid(false); setNotice(language === "en" ? "Reset to initial sample." : "已恢复初始示例。");}}>{words.reset}</button>
    {notice && <small role="status">{notice}</small>}
  </>} />;
}

const gradientSample = gradientDescentEngine.preset(0);
function Gradient({ language, observation }: Props) {
  const words = labels[language];
  const [config, setConfig] = useState(gradientSample);
  const [cursor, setCursor] = useState(1);
  const [baseline, setBaseline] = useState<number[]>();
  const [notice, setNotice] = useState("");
  const result = useMemo(() => gradientDescentEngine.run(config), [config]);
  const point = result.steps[cursor-1] ?? result.initial;
  const active = [result.initial.loss, ...result.steps.map(step => step.loss)];
  const max = Math.log1p(Math.max(1, ...active, ...(baseline ?? [])));
  const plot = (trace: number[]) => trace.map((loss,index) => [30+index*272/config.maxSteps, 173-142*Math.log1p(loss)/max].join(",")).join(" ");
  useEffect(() => {
    observation.current = { problem: "quadratic gradient descent", epoch: String(cursor), lossTrain: String(point.loss),
      learningRate: String(config.learningRate), settings: JSON.stringify({ config, point, baseline }) };
  }, [config, cursor, point, baseline, observation]);
  return <Stage words={words} name="gradient" title={words.gradient} caption={words.trace} graph={<>
    <svg className="model-loss" viewBox="0 0 330 200" role="img" aria-label={words.loss}>
      <path d="M30 20v153h272" className="model-grid"/>
      {baseline && <polyline points={plot(baseline)} stroke={colors[1]} strokeDasharray="5 3" fill="none" strokeWidth="2"/>}
      <polyline points={plot(active.slice(0,cursor+1))} stroke={colors[0]} fill="none" strokeWidth="2.5"/>
      <circle cx={30+cursor*272/config.maxSteps} cy={173-142*Math.log1p(point.loss)/max} r="4" fill={colors[0]}/>
    </svg>
    <p>{words.lossLog}</p><Step words={words} cursor={cursor} total={result.steps.length} seek={setCursor}/>
    <p data-model-result>w = {point.position.toPrecision(4)} · {words.loss} {point.loss.toPrecision(4)}
      {cursor === result.steps.length && ` · ${result.converged ? words.converged : words.limit}`}</p>
  </>} options={<>
    <label>{words.learningRate}<select value={config.learningRate} onChange={event => {setConfig({...config,learningRate:Number(event.target.value)}); setCursor(0);}}>
      {[0.05,0.25,0.5,0.85,1.25].map(value => <option key={value}>{value}</option>)}</select></label>
    <label>{words.start} <output>{config.start}</output><input type="range" min={-20} max={20} value={config.start}
      onChange={event => {setConfig({...config,start:Number(event.target.value)}); setCursor(0);}} /></label>
    <button type="button" onClick={() => { setBaseline(active); setNotice(language === "en" ? "Baseline saved." : "已保留本轮曲线作基线。"); }}>{baseline ? (language === "en" ? "Baseline saved ✓" : "已保留基线 ✓") : words.baseline}</button>
    {baseline && <button type="button" onClick={() => { setBaseline(undefined); setNotice(language === "en" ? "Baseline cleared." : "已清除基线。"); }}>{words.clear}</button>}
    <button type="button" onClick={() => {setConfig(gradientSample);setCursor(1);setBaseline(undefined);setNotice(language === "en" ? "Reset to initial sample." : "已恢复初始示例。");}}>{words.reset}</button>
    {notice && <small role="status">{notice}</small>}
  </>} />;
}

export function ModelWorkbench(props: Props & { lesson?:string }) {
  if (props.lesson === "knn-classification") return <Neighbors {...props} />;
  if (props.lesson === "k-means") return <Clusters {...props} />;
  return <Gradient {...props} />;
}
