"use client";
import { useEffect, useRef, useState } from "react";
const draftKey = "algoverse.explore.question.v41";
export function QuickQuestion({ visible }: { visible: boolean }) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [manual, setManual] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try {
      setText(sessionStorage.getItem(draftKey) ?? "");
    } catch {}
  }, []);
  useEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);
  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    const input = field.current;
    if (!input) return;
    function keepScroll(event: WheelEvent) {
      if (!input || event.ctrlKey) return;
      if (
        (event.deltaY < 0 && input.scrollTop <= 0) ||
        (event.deltaY > 0 &&
          input.scrollTop + input.clientHeight >= input.scrollHeight - 1)
      )
        event.preventDefault();
    }
    input.addEventListener("wheel", keepScroll, { passive: false });
    return () => input.removeEventListener("wheel", keepScroll);
  }, []);
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  async function send() {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text.trim());
      location.assign("/ai-tutor");
    } catch {
      setManual(true);
      field.current?.focus();
      field.current?.select();
    }
  }
  return (
    <aside
      className="v41-ask"
      data-shown={visible}
      data-open={open && visible}
      inert={!visible}
      aria-label="AI 快捷提问"
    >
      <button
        ref={trigger}
        className="v41-ask-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="v41-question"
        tabIndex={open ? -1 : 0}
        onClick={() => setOpen(true)}
      >
        去提问 <span aria-hidden>↗</span>
      </button>
      <form
        id="v41-question"
        inert={!open}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
      >
        <header>
          <h3>今天，你想弄懂什么？</h3>
          <button aria-label="关闭提问" type="button" onClick={close}>
            ×
          </button>
        </header>
        <textarea
          ref={field}
          placeholder="输入你的计算机问题……"
          aria-label="输入你的计算机问题"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setManual(false);
            try {
              sessionStorage.setItem(draftKey, e.target.value);
            } catch {}
          }}
        />
        {manual && (
          <p role="status">
            请先手动复制问题，再<a href="/ai-tutor">前往阿洛</a>。
          </p>
        )}
        <footer>
          <small>由 AI 助教阿洛提供支持</small>
          <button
            type="submit"
            disabled={!text.trim()}
            title="复制问题，前往阿洛粘贴发送"
          >
            复制并前往 ↗
          </button>
        </footer>
      </form>
    </aside>
  );
}
