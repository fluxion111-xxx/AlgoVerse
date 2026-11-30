"use client";

import { useMemo, useState } from "react";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import cpp from "highlight.js/lib/languages/cpp";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import xml from "highlight.js/lib/languages/xml";

for (const [name, grammar] of Object.entries({ bash, cpp, java, javascript, json, python, rust, sql, xml })) hljs.registerLanguage(name, grammar);

export function lessonLanguage(path: string) {
  const extension = path.split(".").at(-1)?.toLowerCase() ?? "";
  return ({ py: "python", js: "javascript", rs: "rust", sh: "bash", h: "c", hpp: "cpp", html: "xml" } as Record<string, string>)[extension] ?? extension;
}

export function LessonCode({ body, language }: { body: string; language: string }) {
  const [copy, setCopy] = useState("");
  const highlighted = useMemo(() => typeof language === "string" && hljs.getLanguage(language) && body.length <= 48000 ?
    hljs.highlight(body, { language, ignoreIllegals: true }).value : null, [body, language]);

  return <figure className="lesson-code">
    <figcaption><span>{hljs.getLanguage(language)?.name ?? (language || "代码")}</span>
      <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(body); setCopy("已复制"); }
        catch { setCopy("复制失败"); }
      }}>{copy || "复制代码"}</button>
    </figcaption>
    <pre tabIndex={0} aria-label="代码片段">{highlighted === null ? <code>{body}</code> :
      // The highlighter escapes source text and emits only token spans.
      <code dangerouslySetInnerHTML={{ __html: highlighted }} />}</pre>
    <span className="sr-only" role="status">{copy}</span>
  </figure>;
}
