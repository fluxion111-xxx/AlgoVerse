"use client";
import { createContext, useContext, useEffect, type RefObject } from "react";
import type { RuntimeTrial } from "../runtimeTrial";

export type TaskState = {
  source?: string;
  parameters?: unknown;
  status?: string;
  error?: string;
  trial?: RuntimeTrial;
  result?: unknown;
  frame?: unknown;
};
export const TaskObservation = createContext<RefObject<
  Record<string, string>
> | null>(null);

function bounded(value: unknown) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 1900 ? text.slice(0, 1899) + "…" : text;
}

/** Adapters describe displayed state. Save actions remain independent of AI. */
export function useTaskObservation(state: TaskState) {
  const context = useContext(TaskObservation);
  useEffect(() => {
    if (!context) return;
    const { trial, ...current } = state;
    const fields = {
      ...current,
      ...(trial && {
        result: {
          parameters: trial.parameters,
          metrics: trial.metrics,
          runtime: trial.runtimeVersion,
        },
        frame: state.frame ?? {
          columns: trial.columns,
          first: trial.steps.slice(0, 3),
          last: trial.steps.slice(-2),
        },
      }),
    };
    context.current = Object.fromEntries(
      Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key, bounded(value)]),
    );
  });
}
