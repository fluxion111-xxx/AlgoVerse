import { isRoomObservation, type RoomObservation } from "./roomObservation";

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

function request(target: Window, message: object, accept: (value: unknown) => RoomObservation | undefined) {
  return new Promise<RoomObservation>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error("Experiment environment did not respond"));
    }, 3500);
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

export function observeNativeRoom(target: Window, room: string) {
  return request(target, { op: "snapshot" }, (value) =>
    isRoomObservation(value, room) ? value : undefined,
  );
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
