import type { RuntimeTrial } from "../runtimeTrial";

export type StudioTask = {
  id: string;
  title: string;
  description: string;
  space: string;
  runtime: string;
  topicIds: readonly string[];
  goal: string;
  steps: readonly string[];
  starter: string;
  challenge: string;
};

export type StudioControls = { rows?:number; bits?:string; step?:number; hypothesis?:string };
export type StudioProps = {
  task: StudioTask;
  initial?: RuntimeTrial;
  onResult?: (trial: RuntimeTrial) => Promise<void>;
  onControlsChange?:(controls:StudioControls)=>void;
  onSourceChange?: (source: string) => void;
};
