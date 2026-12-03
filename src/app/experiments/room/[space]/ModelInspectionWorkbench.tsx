"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { convolutionWindowLab, pcaProjectionLab } from "@/lib/experiments/curriculumAI";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import "./model-workbench.css";
import "./model-inspection.css";

type Props = { language: RoomLanguage; lesson?: string; observation: RefObject<Record<string, string>> };

function Slider({ label, value, min, max, change }: { label: string; value: number; min: number; max: number; change: (n: number) => void }) {
  return <label>{label} <output>{value}</output>
    <input type="range" aria-label={label} min={min} max={max} value={value} onChange={event => change(Number(event.target.value))}/>
  </label>;
}

function Convolution({ language, observation }: Props) {
  const en = language === "en";
  const [config, setConfig] = useState(() => convolutionWindowLab.preset(0));
  const [cursor, seek] = useState(0);
  const [edit, setEdit] = useState({ list: "convolutionSamples" as "convolutionSamples" | "convolutionKernel", index: 0 });
  const result = useMemo(() => convolutionWindowLab.run(config), [config]);
  const { convolutionPadding: padding, convolutionStride: stride, convolutionSamples: samples, convolutionKernel: kernel } = config;
  const padded = [...Array<number>(padding).fill(0), ...samples, ...Array<number>(padding).fill(0)];
  const length = Number(result.metrics.convolutionOutputSize);
  const current = Math.min(cursor, Math.max(0, length - 1));
  const row = length ? result.steps[current] : undefined;
  const left = current * stride;
  const inputName = en ? "Input" : "输入";
  const kernelName = en ? "Kernel" : "卷积核";
  const outputName = en ? "Output" : "输出";
  useEffect(() => {
    observation.current = { problem: "1D cross-correlation", epoch: String(current + 1),
      settings: JSON.stringify({ input: samples, kernel, padding, stride, window: row ?? null, outputSize: length, output: result.metrics.convolutionOutputValues }) };
  }, [samples, kernel, padding, stride, current, row, length, result, observation]);
  function setCoefficient(n: number) {
    setConfig({ ...config, [edit.list]: config[edit.list].map((value, i) => i === edit.index ? n : value) });
  }
  function changeLength(size: number) {
    const values = [...samples, ...Array<number>(size).fill(0)].slice(0, size);
    setConfig({ ...config, convolutionSamples: values });
    if (edit.list === "convolutionSamples" && edit.index >= size) setEdit({ ...edit, index: size - 1 });
  }
  return <section className="model-workbench model-inspection" data-model-inspection="convolution">
    <section className="model-stage"><h2>{en ? "Convolution windows" : "卷积窗口"}</h2>
      <p>{en ? "Choose an output to trace its window. Kernel coefficients keep their written order (cross-correlation)." : "选择输出格，跟踪输入窗口。核系数按原顺序计算，采用互相关。"}</p>
      <div className="inspection-track" role="group" aria-label={inputName}><h3>{inputName}</h3><div>
        {padded.map((n, i) => {
          const source = i - padding;
          const pad = source < 0 || source >= samples.length;
          const highlighted = Boolean(row && i >= left && i < left + kernel.length);
          if (pad) return <span key={i} className="inspection-zero" data-window={highlighted} title={en ? "Zero padding" : "补零"}>{n}</span>;
          return <button key={i} type="button" data-window={highlighted} aria-label={`${inputName} ${source + 1}`}
            aria-pressed={edit.list === "convolutionSamples" && edit.index === source}
            onClick={() => setEdit({ list: "convolutionSamples", index: source })}>{n}</button>;
        })}</div></div>
      <div className="inspection-track" role="group" aria-label={kernelName}><h3>{kernelName}</h3><div>
        {kernel.map((n, i) => <button type="button" key={i} aria-label={`${kernelName} ${i + 1}`}
          aria-pressed={edit.list === "convolutionKernel" && edit.index === i} onClick={() => setEdit({ list:"convolutionKernel", index:i })}>{n}</button>)}</div></div>
      {row && <p className="inspection-equation" data-dot-product>{String(row[3]).split("、").map(n => Number(n) < 0 ? `(${n})` : n).join(" + ")} = <strong>{row[4]}</strong></p>}
      <div className="inspection-track" role="group" aria-label={outputName}><h3>{outputName} <small>{length}</small></h3><div>
        {length ? result.steps.map((step, i) => <button key={i} type="button" aria-label={`${outputName} ${i + 1}`}
          data-window={i === current} aria-pressed={i === current} onClick={() => seek(i)}>{step[4]}</button>) :
          <p role="status">{en ? "The kernel does not fit. Extend the input or increase padding." : "窗口超出输入。可增加输入长度或补零。"}</p>}</div></div>
    </section>
    <aside className="model-controls">
      <Slider label={en ? "Stride" : "步幅"} value={stride} min={1} max={8} change={n => setConfig({ ...config, convolutionStride:n })}/>
      <Slider label={en ? "Zero padding" : "两端补零"} value={padding} min={0} max={6} change={n => setConfig({ ...config, convolutionPadding:n })}/>
      <Slider label={en ? "Input length" : "输入长度"} value={samples.length} min={1} max={16} change={changeLength}/>
      <Slider label={`${edit.list === "convolutionSamples" ? inputName : kernelName} ${edit.index + 1}`} value={config[edit.list][edit.index]}
        min={edit.list === "convolutionSamples" ? -20 : -9} max={edit.list === "convolutionSamples" ? 20 : 9} change={setCoefficient}/>
      <button type="button" onClick={() => { setConfig(convolutionWindowLab.preset(0)); seek(0); setEdit({ list:"convolutionSamples", index:0 }); }}>{en ? "Reset sample" : "恢复示例"}</button>
    </aside>
  </section>;
}

function Projection({ language, observation }: Props) {
  const en = language === "en";
  const [config, setConfig] = useState(() => pcaProjectionLab.preset(0));
  const [index, select] = useState(0);
  const [showPrincipal, toggle] = useState(false);
  const result = useMemo(() => pcaProjectionLab.run(config), [config]);
  const { pcaAngle:angle, pcaSamples:samples } = config;
  const { principalAngle, manualRetained, principalRetained } = result.metrics;
  const principal = Number.parseFloat(principalAngle);
  const axis = (degrees: number) => [Math.cos(degrees*Math.PI/180), Math.sin(degrees*Math.PI/180)];
  const manualAxis = axis(angle), principalAxis = Number.isFinite(principal) ? axis(principal) : manualAxis;
  const currentAxis = showPrincipal ? principalAxis : manualAxis;
  const scale = 117 / Math.max(1, ...result.steps.map(([,x,y]) => Math.hypot(Number(x), Number(y))));
  const point = (x: number, y: number) => ({ x:150 + x*scale, y:150 - y*scale });
  const pointName = en ? "Sample" : "样本";
  const retained = (n:string) => en && n === "无定义" ? "Undefined" : n;
  useEffect(() => {
    observation.current = { problem:"PCA projection", settings:JSON.stringify({ samples, angle, selected:index, displayedAxis:showPrincipal?"principal":"manual", metrics:result.metrics, projection: result.steps[index] }) };
  }, [samples, angle, index, showPrincipal, result, observation]);
  function move(coordinate: number, value: number) {
    setConfig({ ...config, pcaSamples:samples.map((sample,i) => i === index ? sample.map((v,k) => k === coordinate ? value : v) : sample) });
  }
  return <section className="model-workbench model-inspection" data-model-inspection="pca">
    <section className="model-stage"><h2>{en ? "PCA directions and projections" : "PCA 主方向与投影"}</h2>
      <p>{en ? "The diagram is centered on the sample mean. Dotted lines connect samples to their projections." : "图心为样本均值。点线连向各自的投影。"}</p>
      <svg className="model-scatter" viewBox="0 0 300 300" role="img" aria-label={en?"Centered samples and axes":"中心化样本与两条投影轴"}>
        <path d="M12 150H288 M150 12V288" className="model-grid"/>
        {[manualAxis,principalAxis].map(([x,y],i) => <line key={i} x1={150-x*135} y1={150+y*135} x2={150+x*135} y2={150-y*135}
          stroke={i?"#96bfa9":"#e0cdae"} strokeDasharray={i?"7 4":undefined} strokeWidth={i===Number(showPrincipal)?2.5:1.2}/>)}
        {result.steps.map((row,i) => {
          const sample = point(Number(row[1]), Number(row[2])), score = Number(row[showPrincipal?4:3]);
          const projection = point(score*currentAxis[0],score*currentAxis[1]);
          return <g key={i}><line x1={sample.x} y1={sample.y} x2={projection.x} y2={projection.y} stroke="#c4c4b8" strokeDasharray="2 3"/>
            <circle cx={projection.x} cy={projection.y} r={3} fill="#e2cfac"/>
            <circle cx={sample.x} cy={sample.y} r={i===index?6:4} fill="#a6c7b2" stroke="#18251c"/></g>;
        })}
      </svg>
      <p data-pca-metrics>{en?"Chosen axis":"手选轴"} {retained(manualRetained)} · {en?"Principal axis":"主轴"} {retained(principalRetained)}</p>
      <p>{en?"Principal direction":"主方向"} {Number.isFinite(principal) ? principalAngle : (en?"All directions tie":"任意方向等价")}</p>
    </section>
    <aside className="model-controls">
      <Slider label={en?"Chosen angle":"手选角度"} min={0} max={179} value={angle} change={n => setConfig({ ...config, pcaAngle:n })}/>
      <label>{en?"Project onto":"显示投影"}<select value={showPrincipal?"principal":"chosen"} onChange={e => toggle(e.target.value==="principal")}>
        <option value="chosen">{en?"Chosen axis":"手选轴"}</option><option value="principal">{en?"Principal axis":"主轴"}</option></select></label>
      <label>{pointName}<select value={index} onChange={e => select(Number(e.target.value))}>{samples.map((_,i) => <option key={i} value={i}>{i+1}</option>)}</select></label>
      {["X","Y"].map((label,k) => <Slider key={label} label={label} value={samples[index][k]} min={-10} max={10} change={v => move(k,v)}/>)}
      <button type="button" onClick={() => { setConfig(pcaProjectionLab.preset(0)); select(0); toggle(false); }}>{en?"Reset sample":"恢复示例"}</button>
    </aside>
  </section>;
}

export function ModelInspectionWorkbench(props: Props) {
  if (props.lesson === "pca-projection") return <Projection {...props}/>;
  return <Convolution {...props}/>;
}
