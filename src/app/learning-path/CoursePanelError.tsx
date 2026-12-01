"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function CoursePanelError({ message, retry = false }: { message: string; retry?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <div className="course-panel-error" role="alert">
    <p>{message}</p>
    {retry && <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      {pending ? "正在重试…" : "重新加载"}
    </button>}
  </div>;
}
