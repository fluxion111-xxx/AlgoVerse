import { execFileSync } from "node:child_process";
import { posix } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";

function fenced(text, lang = "") {
  const longest = Math.max(2, ...Array.from(text.matchAll(/`+/g), match => match[0].length));
  const fence = "`".repeat(longest + 1);
  return `\n\n${fence}${lang}\n${text}\n${fence}\n\n`;
}

function jupytext(body) {
  const parts = body.split(/^# %%(?: \[([^\]]+)\])?[^\r\n]*\r?$/m);
  const blocks = [];
  for (let index = 1; index < parts.length; index += 2) {
    const value = parts[index + 1].trim();
    if (value) blocks.push(parts[index] === "markdown" ? value.replace(/^# ?/gm, "") : fenced(value, "python"));
  }
  return blocks.join("\n\n");
}

function jupyterMarkdown(body) {
  const titles = new Map([["{admonition}", "Note"], ["{note}", "Note"], ["{tip}", "Tip"],
    ["{warning}", "Warning"], ["{important}", "Important"], ["{seealso}", "See also"], ["{exercise}", "Exercise"]]);
  const directives = fromMarkdown(body).children.filter(node => node.type === "code" && titles.has(node.lang));
  for (const node of directives.reverse()) {
    const title = node.meta || titles.get(node.lang);
    const prose = node.value.replace(/^(?::[-\w]+:[^\r\n]*\r?\n)+[\r\n]*/, "");
    const { start, end } = node.position;
    body = body.slice(0, start.offset) + `### ${title}\n\n${prose}\n` + body.slice(end.offset);
  }
  return directives.length ? body : "";
}

function rstSource(row, files) {
  return row.body.replace(/^([ \t]*)\.\. (?:literalinclude|include)::[ \t]+(\S+)(?:\r?\n\1[ \t]+:[^\r\n]*)*/gm,
    (whole, indent, reference) => {
      // Literal includes can specify line ranges. Preserve them as local file references.
      const path = posix.normalize(posix.join(posix.dirname(row.path), reference));
      if (!files.has(path)) return whole;
      return `${indent}\`${reference} <${reference}>\`_`;
    });
}

function latexSource(row, files) {
  const environments = { exc: "Exercise", thm: "Theorem", lem: "Lemma", definition: "Definition", example: "Example" };
  const body = row.source_id === "open-data-structures-java" ? odsForJava(row.body) : row.body;
  return body
    .replace(/\\begin\{(exc|thm|lem|definition|example)\}(?:\[([^\]\r\n]*)\])?/g, (_, name, title) =>
      `\n\\subsubsection*{${title || environments[name]}}\n`)
    .replace(/\\end\{(?:exc|thm|lem|definition|example)\}/g, "\n")
    .replace(/\\(?:codeimport|javaimport)\{([^}\r\n]+)\}/g, (whole, reference) => {
      const name = reference.split(".")[0] + ".java";
      const path = [...files].find(path => path.endsWith("/" + name) && path.startsWith("java/"));
      return path ? `\\href{${posix.relative(posix.dirname(row.path), path)}}{${posix.basename(path)}}` : whole;
    })
    .replace(/\\(?:java|code)(?=[{])/g, "\\texttt");
}

function odsForJava(source) {
  const languages = /\\(javaonly|cpponly|notpcode|pcodeonly)\{/g;
  let offset = 0;
  let result = "";
  for (let marker; (marker = languages.exec(source));) {
    const start = languages.lastIndex;
    let end = start;
    let depth = 1;
    for (; end < source.length && depth > 0; end++) {
      if (source[end] === "\\" && "{}".includes(source[end + 1])) { end++; continue; }
      if (source[end] === "{") depth++;
      if (source[end] === "}") depth--;
    }
    if (depth) break;
    result += source.slice(offset, marker.index);
    if (marker[1] === "javaonly" || marker[1] === "notpcode") result += odsForJava(source.slice(start, end - 1));
    languages.lastIndex = end;
    offset = end;
  }
  return (result + source.slice(offset)).replace(/(?<!\\)#([^#\r\n]+)#/g,
    (_, code) => `\\texttt{${code.replace(/[%_&]/g, value => "\\" + value)}}`);
}

function markdeep(body) {
  return body.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/^\s*<(?:!doctype|meta|link|\/?html|\/?body)\b[^>]*>[ \t]*$/gim, "")
    .replace(/^\s*<!--[^\r\n]*-->[ \t]*$/gm, "")
    .replace(/^ {4,}(\*\*[^\r\n]+\*\*)\s*$/gm, "$1")
    .replace(/(!\[[^\r\n]*?\]\([^\s)]+)[ \t]+(?:width|height)=["'][^"']+["']\s*\)/g, "$1)");
}

export async function renderPublishedChapters(client, pandoc, sourceId) {
  const run = (args, body) => execFileSync(pandoc, args, { input: body, encoding: "utf8", timeout: 20000,
    maxBuffer: 8 * 1024 * 1024, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  const version = run(["--version"], "").split(/\r?\n/)[0];
  if (version !== "pandoc 3.9") throw new Error("Teaching projection requires Pandoc 3.9");
  const { rows } = await client.query(`SELECT ch.source_id,ch.revision,ch.path,ch.body,c.metadata->>'format' AS format
    FROM resources.public_chapters ch JOIN resources.public_catalog c ON c.id=ch.source_id
    WHERE ($1::text IS NULL OR ch.source_id=$1) AND (c.metadata->>'format' IN ('rst','latex','markdeep','html')
       OR (c.metadata->>'format'='jupyterbook' AND (ch.path LIKE '%.py' OR (ch.path LIKE '%.md' AND ch.body LIKE '%\`\`\`{%'))))
    ORDER BY ch.source_id,ch.position`, [sourceId ?? null]);
  const { rows: availableFiles } = await client.query("SELECT source_id,path FROM resources.public_files");
  const filesBySource = new Map();
  for (const file of availableFiles) {
    if (!filesBySource.has(file.source_id)) filesBySource.set(file.source_id, new Set());
    filesBySource.get(file.source_id).add(file.path);
  }
  const rendered = [];
  const skipped = [];
  for (const row of rows) {
    const files = filesBySource.get(row.source_id) ?? new Set();
    try {
      let body;
      if (row.format === "markdeep") body = markdeep(row.body);
      else if (row.format === "jupyterbook") {
        body = row.path.endsWith(".py") ? jupytext(row.body) : jupyterMarkdown(row.body);
        if (!body && row.path.endsWith(".md")) continue;
      }
      else {
        const source = row.format === "rst" ? rstSource(row, files) : row.format === "latex" ? latexSource(row, files) : row.body;
        body = run(["--sandbox", `--from=${row.format === "latex" ? "latex+raw_tex" : row.format}`,
          "--to=markdown+tex_math_dollars+fenced_code_blocks+pipe_tables-raw_html", "--wrap=none"], source);
      }
      if (!body.trim()) { skipped.push(`${row.source_id}/${row.path}`); continue; }
      rendered.push({ ...row, body });
    } catch {
      skipped.push(`${row.source_id}/${row.path}`);
    }
  }
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(73681943)");
    for (const row of rendered) await client.query(`INSERT INTO resources.chapter_presentations VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT(source_id,revision,path) DO UPDATE SET body=excluded.body,processor=excluded.processor`,
    [row.source_id, row.revision, row.path, row.body, row.format === "markdeep" || row.format === "jupyterbook" ? "algoverse-v1" : version]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  return { rendered: rendered.length, skipped };
}
