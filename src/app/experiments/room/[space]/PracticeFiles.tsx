"use client";

import { useRef, useState, type RefObject } from "react";
import type { RoomLanguage } from "@/lib/experiments/roomLanguage";
import { practiceFileLimit, type PracticeAdapter } from "@/lib/experiments/practiceFiles";

export function PracticeFiles({ room, inquiry, language, adapter }: { room: string; inquiry?: string; language: RoomLanguage; adapter: () => PracticeAdapter | null }) {
  const en = language === "en";
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetting, confirmReset] = useState(false);

  async function perform(action: (tool: PracticeAdapter) => Promise<void>) {
    const tool = adapter();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (!tool) throw Error("Workspace unavailable");
      await action(tool);
      setMessage(en ? "Done." : "操作完成。");
    } catch {
      setMessage(en ? "Check the file, or wait for the workspace." : "请检查文件。或等工作台就绪。");
    } finally { setBusy(false); }
  }

  async function save(tool: PracticeAdapter) {
    const data = await tool.read();
    if (data === undefined) throw Error("Empty snapshot");
    const blob = new Blob([JSON.stringify({ version: 1, room, inquiry, data })], { type: "application/json" });
    if (blob.size > practiceFileLimit) throw Error("Snapshot is too large");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `algoverse-${room}${inquiry ? "-" + inquiry : ""}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function restore(tool: PracticeAdapter, file: File) {
    if (file.size > practiceFileLimit) throw Error("Snapshot is too large");
    const snapshot = JSON.parse(await file.text());
    if (snapshot?.version !== 1 || snapshot.room !== room || !Object.hasOwn(snapshot, "data")) throw Error("Wrong workspace file");
    await tool.restore(snapshot.data);
  }

  return <section className="room-practice-files" aria-label={en ? "Practice files" : "练习文件"}>
    <button type="button" disabled={busy} onClick={() => void perform(save)}>{en ? "Save practice file" : "保存练习文件"}</button>
    <button type="button" disabled={busy} onClick={() => input.current?.click()}>{en ? "Restore practice file" : "恢复练习文件"}</button>
    <input ref={input} type="file" accept=".json,application/json" hidden onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void perform(tool => restore(tool, file));
    }} />
    <button type="button" disabled={busy} onClick={() => {
      if (resetting) {
        confirmReset(false);
        void perform(async tool => { await tool.reset(); });
      } else confirmReset(true);
    }}>{resetting ? (en ? "Confirm reset" : "确认重置") : (en ? "Reset practice" : "重置练习")}</button>
    {resetting && <button type="button" onClick={() => confirmReset(false)}>{en ? "Cancel reset" : "取消重置"}</button>}
    {message && <small role="status">{message}</small>}
  </section>;
}
