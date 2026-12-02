"use client";
import { useState } from "react";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import { RuntimeEvidence } from "../runtime/RuntimeEvidence";
export function TrialNotebook({
  trial,
  initial,
  onResult,
}: {
  trial?: RuntimeTrial;
  initial?: RuntimeTrial;
  onResult?: (t: RuntimeTrial) => Promise<void>;
}) {
  const [hypothesis, setHypothesis] = useState(initial?.hypothesis ?? "");
  const [rounds, setRounds] = useState<RuntimeTrial[]>(initial ? [initial] : []);
  return (
    <div className="trial-book">
      <label className="studio-label">
        我的猜想
        <input
          maxLength={300}
          value={hypothesis}
          onChange={(e) => setHypothesis(e.target.value)}
          placeholder="我预计会发生什么？"
        />
      </label>
      <button
        disabled={!trial}
        onClick={() => trial && setRounds((r) => [...r.slice(-1), { ...trial, hypothesis }])}
      >
        记录当前观测
      </button>
      {rounds.length > 0 && (
        <RuntimeEvidence
          key={JSON.stringify(rounds.at(-1))}
          trial={rounds.at(-1)!}
          previous={rounds.at(-2)}
          onResult={onResult}
        />
      )}
    </div>
  );
}
