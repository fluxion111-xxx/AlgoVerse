export type RoomObservation = { room: string; fields: Record<string, string> };
const allowed: Record<string, string> = {
  programming: "status notebook cellCount lastOutput lesson input step line globals frames source language revision controls diagnostics engine",
  circuits: "circuit components signals wires message controls revision runId outputs",
  database: "draft lastSql columns rows returnedRows error plan state algorithm tree array inputs commands animation controls revision runId affectedRows inTransaction",
  learning:
    "epoch lossTrain lossTest learningRate activation problem regularization layers batchSize noise trainingShare updates trainSize testSize evaluation settings",
  graphics: "status angle camera projection viewport draws surface baseline",
  git: "command history graph level",
  events: "status time servers messages fixture messageLatencyMs",
  compiler: "code status tokens syntax options analysis selectedText",
  structures: "algorithm tree array inputs commands animation",
  systems: "algorithm processes quantum lastRun error stats averages playback",
  networks: "scenario checks time mode nodes links queued error selectedPacket controls revision runId probes counters wireLosses",
};
export function isRoomObservation(
  value: unknown,
  room: string,
  guided = false,
): value is RoomObservation {
  if (!Object.hasOwn(allowed, room) || typeof value !== "object" || !value)
    return false;
  const v = value as RoomObservation;
  if (
    v.room !== room ||
    !v.fields ||
    typeof v.fields !== "object" ||
    Array.isArray(v.fields)
  )
    return false;
  const keys = new Set((guided ? "source parameters status error result frame" : allowed[room] + " runtimeErrors").split(" "));
  const entries = Object.entries(v.fields);
  return (
    entries.length > 0 &&
    entries.every(
      ([k, s]) => keys.has(k) && typeof s === "string" && s.length <= 3000,
    ) &&
    JSON.stringify(value).length <= 18000
  );
}
