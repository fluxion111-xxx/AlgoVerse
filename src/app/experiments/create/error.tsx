"use client";
import Link from "next/link";
export default function WorkbenchError({reset}:{reset:()=>void}) {
  return <main className="lab-frame"><h1 className="lab-title">研究暂时无法读取</h1><div className="lab-ribbon"><button onClick={reset}>再试一次</button><Link href="/experiments/compare">查看记录</Link></div></main>;
}
