import { isRoomObservation, type RoomObservation } from "./roomObservation";
import { parseLiveRoomCommand, type LiveRoomCommand } from "./liveRoom";
import type { GuideTarget, NativeGuideSample } from "./onboarding";

export type NativeRoomCommand =
  | { kind: "camera-angle"; degrees: number }
  | { kind: "training-rate"; value: string }
  | { kind: "training-activation"; value: string }
  | { kind: "training-step" };

const commandRoom: Record<NativeRoomCommand["kind"], string> = {
  "camera-angle": "graphics",
  "training-rate": "learning",
  "training-activation": "learning",
  "training-step": "learning",
};

function request<T>(target: Window, message: object, accept: (value: unknown) => T | undefined, timeoutMs = "revision" in message ? 13000 : 3500) {
  return new Promise<T>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error("Experiment environment did not respond"));
    }, timeoutMs);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timeout);
      channel.port1.close();
      const observation = accept(data);
      if (observation) resolve(observation);
      else reject(new Error("Experiment environment rejected the request"));
    };
    target.postMessage({ ...message, channel: "algoverse-room/1" }, "*", [channel.port2]);
  });
}

export function readNativeGuide(target: Window, room: NativeGuideSample["room"], step: GuideTarget) {
  return request<NativeGuideSample>(target, { op: "guide", target: step }, (value) => {
    const sample = value as NativeGuideSample | null;
    if (!sample || typeof sample !== "object" || sample.room !== room || typeof sample.ready !== "boolean") return;
    if (sample.room === "circuits" && (!Array.isArray(sample.inputs) || !Array.isArray(sample.outputs))) return;
    if (sample.room === "networks" && !Array.isArray(sample.nodes)) return;
    return sample;
  }, 850);
}

export function clearNativeGuide(target: Window) {
  target.postMessage({ channel: "algoverse-room/1", op: "guide-clear" }, "*");
}

export function runNativeGuide(target: Window, room: NativeGuideSample["room"], step: GuideTarget, revision: string) {
  return request(target, { op: "guide-run", target: step, revision }, (value) => {
    const response = value as { accepted?: unknown; observation?: unknown } | null;
    return response?.accepted === true && isRoomObservation(response.observation, room) ? response.observation : undefined;
  });
}

export function runLiveRoom(target: Window, room: string, command: LiveRoomCommand, revision: string) {
  if (!parseLiveRoomCommand(room, command)) return Promise.reject(Error("Unsupported experiment action"));
  return request(target, { op: "run", command, revision }, (value) => {
    const response = value as { accepted?: unknown; observation?: unknown } | null;
    return response?.accepted === true && isRoomObservation(response.observation, room) ? response.observation : undefined;
  });
}

export function observeNativeRoom(target: Window, room: string) {
  return request(target, { op: "snapshot" }, (value) =>
    isRoomObservation(value, room) ? value : undefined,
  );
}

export async function nativePracticeFile(target: Window, action: "read" | "restore", data?: unknown) {
  const response = await request(target, { op: "practice-file", action, data }, value => {
    if (value && typeof value === "object" && "ok" in value && value.ok === true) return value as { ok: true; data?: unknown };
  }, 8000);
  return response.data;
}

// Apply one approved action to the active frame and return its measured state.
export function controlNativeRoom(target: Window, room: string, command: NativeRoomCommand) {
  if (commandRoom[command.kind] !== room) {
    return Promise.reject(new Error("The current experiment does not support that action"));
  }
  return request(target, { op: "control", command }, (value) => {
    const response = value as { accepted?: unknown; observation?: unknown } | null;
    return response?.accepted === true && isRoomObservation(response.observation, room)
      ? response.observation : undefined;
  });
}
