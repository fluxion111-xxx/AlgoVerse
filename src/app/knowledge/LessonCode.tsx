"use client";

import { useMemo, useState } from "react";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cmake from "highlight.js/lib/languages/cmake";
import cpp from "highlight.js/lib/languages/cpp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import makefile from "highlight.js/lib/languages/makefile";
import powershell from "highlight.js/lib/languages/powershell";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import shell from "highlight.js/lib/languages/shell";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

for (const [name, grammar] of Object.entries({ bash, c, cmake, cpp, css, diff, dockerfile, java, javascript, json,
  makefile, powershell, python, rust, shell, sql, typescript, xml, yaml })) hljs.registerLanguage(name, grammar);

const names: Record<string, string> = { bash: "Bash", sh: "Shell", zsh: "Zsh", shell: "终端", console: "终端",
  terminal: "终端", output: "输出", log: "输出", text: "纯文本", plain: "纯文本", plaintext: "纯文本",
  html: "HTML", batch: "批处理" };

export function codeLanguageLabel(language: string) {
  return names[language.toLowerCase()] ?? hljs.getLanguage(language)?.name ?? (language || "代码");
}

export function lessonLanguage(path: string) {
  const extension = path.split(".").at(-1)?.toLowerCase() ?? "";
  return ({ py: "python", js: "javascript", ts: "typescript", rs: "rust", sh: "bash", ps1: "powershell",
    h: "c", hpp: "cpp" } as Record<string, string>)[extension] ?? extension;
}

function numberedMarkup(markup: string) {
  const active: string[] = [];
  const lines = markup.split("\n");
  return lines.map((line, index) => {
    const open = active.join("");
    for (const match of line.matchAll(/<span class="[^"]*">|<\/span>/g)) {
      if (match[0] === "</span>") active.pop();
      else active.push(match[0]);
    }
    return '<span class="reader-code-line" data-line="' + (index + 1) + '">' + open + line +
      "</span>".repeat(active.length) + (index + 1 < lines.length ? "\n" : "") + "</span>";
  }).join("");
}

export function LessonCode({ body, language, title, id, lineNumbers = false }: {
  body: string; language: string; title?: string; id?: string; lineNumbers?: boolean;
}) {
  const [copy, setCopy] = useState("");
  const [wrap, setWrap] = useState(true);
  const highlighted = useMemo(() => hljs.getLanguage(language) && body.length <= 48000 ?
    hljs.highlight(body, { language, ignoreIllegals: true }).value : null, [body, language]);
  const output = useMemo(() => lineNumbers ? numberedMarkup(highlighted ??
    body.replace(/[&<>]/g, value => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[value]!)) : highlighted,
  [body, highlighted, lineNumbers]);

  return <figure id={id} className="reader-code" data-wrap={wrap}>
    <figcaption>
      <span>{codeLanguageLabel(language)}{title && <small> · {title}</small>}</span>
      <div className="reader-code-actions">
        <button type="button" aria-pressed={wrap} onClick={() => setWrap(value => !value)}>自动换行</button>
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(body); setCopy("已复制"); }
          catch { setCopy("复制失败"); }
        }}>{copy || "复制代码"}</button>
      </div>
    </figcaption>
    <pre tabIndex={0} aria-label={title ?? codeLanguageLabel(language)}>{output === null ? <code>{body}</code> :
      // Source is escaped before syntax and line-number spans are added.
      <code dangerouslySetInnerHTML={{ __html: output }} />}</pre>
    <span className="sr-only" role="status">{copy}</span>
  </figure>;
}
