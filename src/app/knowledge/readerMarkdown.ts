import type { Element, ElementContent, Root as HtmlRoot } from "hast";
import type { Blockquote, PhrasingContent, Root, RootContent, Text } from "mdast";
import { defaultSchema } from "rehype-sanitize";
import GithubSlugger from "github-slugger";
import { bookdownChunk } from "./bookdownReading.mjs";

const callouts: Record<string, string> = {
  note: "说明", info: "信息", tip: "提示", hint: "提示", warning: "警告", caution: "注意",
  danger: "警告", important: "重要", attention: "注意", seealso: "延伸阅读", exercise: "练习",
  admonition: "说明", details: "展开内容", dropdown: "展开内容",
};

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);
const titleProperty = (title: string) => title ? ' data-reader-title="' + escapeHtml(title) + '"' : "";
const blockTag = (name: string, info = "") => '<div data-reader-block="' + name + '"' + titleProperty(info) + '>';

export function readerCodeInfo(info: string) {
  const first = /^\{\.([\w+#-]+)/.exec(info.trim())?.[1] ?? /^([^\s\[{:]*)/.exec(info.trim())?.[1] ?? "";
  const language = first.toLowerCase() === "c++" ? "cpp" : first.toLowerCase().replace(/[^a-z0-9_+#-]/g, "");
  return { language, title: /\[([^\]\r\n]+)\]/.exec(info)?.[1]?.trim() };
}

type Container = { close: string; tabs?: boolean; tabOpen?: boolean; width: number };
const fenceMarker = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const frontmatterFields = /^(?:title|description|authors?|contributors|tags|layout|chapter|lang|order|metadata|keywords|meta_description|date|slug|sidebar|toc|hide|type|part|difficulty|course|pageTitle|comments|注释)(?:[ \t]*):/im;
const frontmatterBlock = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
const d2lTab = /^:begin_tab:`([^`]+)`$/;
const latexReferenceNames: Record<string, string> = {
  chap: "章节", sec: "小节", fig: "插图", tab: "表格", thm: "定理", lem: "引理", exc: "练习", eq: "公式", page: "对应位置",
};

// Math definitions from the version-pinned Open Data Structures preamble.
export const odsMathMacros = {
  "\\ddiv": "\\operatorname{div}",
  "\\qedhere": "",
  "\\ceil": "{\\lceil #1 \\rceil}",
  "\\Ceil": "{\\left\\lceil #1 \\right\\rceil}",
  "\\floor": "{\\lfloor #1 \\rfloor}",
  "\\Floor": "{\\left\\lfloor #1 \\right\\rfloor}",
  "\\R": "\\mathbb{R}", "\\N": "\\mathbb{N}", "\\Z": "\\mathbb{Z}", "\\Sp": "\\mathbb{S}", "\\E": "\\mathrm{E}",
};

function removeTexIndex(value: string) {
  return value.replace(/\\index\{(?:[^{}\\]|\\[a-zA-Z]+|\\[^a-zA-Z]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, "");
}

export function chapterContributors(text: string) {
  const metadata = frontmatterBlock.exec(text)?.[1] ?? "";
  const contributors = /^contributors:\s*\r?\n((?:[ \t]+[^\r\n]*(?:\r?\n|$))+)/m.exec(metadata)?.[1] ?? "";
  const handles = [...contributors.matchAll(/^\s*-\s+(?:github|name):\s*["']?([^"'\r\n]+)["']?\s*$/gm)]
    .map(match => match[1].trim());
  const primary = /^authors?:[ \t]+["']?([^"'\r\n]+)["']?\s*$/m.exec(metadata)?.[1]?.trim();
  return [...new Set(primary ? [primary, ...handles] : handles)];
}

function referenceLink(reference: string, title = reference) {
  return "[" + title.replace(/[\[\]\\]/g, "\\$&") + "](<" + reference.replace(/>/g, "%3E") + ">)";
}

function mystBlock(kind: string, argument: string, lines: string[]) {
  let start = 0;
  while (/^:[\w-]+:/.test(lines[start] ?? "")) start++;
  if (start && lines[start] === "") start++;
  const content = lines.slice(start).join("\n");
  if (kind === "code-block" || kind === "code") return codeFence(content, argument);
  const body = content.trim();
  if (kind === "eval_rst") {
    const onlyHeading = /^\.\. only:: html\n\s*([^\n]+)\n[ \t]*(?:=+|-+)\s*$/.exec(body);
    return onlyHeading ? "## " + onlyHeading[1].trim() : null;
  }
  if (Object.hasOwn(callouts, kind)) return calloutBlock(kind, argument) + "\n\n" + body + "\n\n" +
    (kind === "details" || kind === "dropdown" ? "</details>" : "</div>");
  if (kind === "math") return "$$\n" + body + "\n$$";
  if (kind === "toc" || kind === "toctree") return body.split("\n").flatMap(line => {
    const item = line.trim();
    if (!item || item.startsWith(":")) return [];
    const labelled = /^(.*?)\s*<([^>]+)>$/.exec(item);
    const ref = labelled?.[2] ?? item;
    return ["- " + referenceLink(ref, labelled?.[1] || ref)];
  }).join("\n");
  if (kind === "image" || kind === "figure") return (argument ? "!" + referenceLink(argument,
    lines.find(line => /^:alt:/.test(line))?.replace(/^:alt:\s*/, "") || body.split("\n")[0] || "教材图片") : "") + (body ? "\n\n" + body : "");
  if (kind === "literalinclude" || kind === "include") return argument ? referenceLink(argument) : body;
  if (kind === "margin" || kind === "sidebar") return calloutBlock("note", argument) + "\n\n" + body + "\n\n</div>";
  return null;
}

function codeFence(body: string, info: string) {
  const longest = Math.max(2, ...Array.from(body.matchAll(/`+/g), match => match[0].length));
  const fence = "`".repeat(longest + 1);
  return fence + info + "\n" + body + "\n" + fence;
}

function calloutBlock(kind: string, title: string) {
  if (kind === "details" || kind === "dropdown") {
    const open = /\s*\{open\}$/.test(title);
    return (open ? "<details open>" : "<details>") + "\n<summary>" +
      escapeHtml(title.replace(/\s*\{open\}$/, "") || callouts[kind]) + "</summary>";
  }
  return blockTag("callout-" + kind, title || callouts[kind]);
}

function normalizeEquationArrays(input: string) {
  return input.replace(/\\begin\{eqnarray\*?\}([\s\S]+?)\\end\{eqnarray\*?\}/g, (_match, contents: string) =>
    "\\begin{aligned}" + contents.replace(/&[ \t]*([^&\r\n]+?)[ \t]*&/g, "& $1 ") + "\\end{aligned}");
}

function normalizeReaderMath(equation: string) {
  return normalizeEquationArrays(equation)
    .replace(/\\begin\{array\}\{((?:[lcr| ]|@\{\})+)\}/g, (_match, columns: string) =>
      "\\begin{array}{" + columns.replace(/@\{\}/g, "") + "}")
    .replace(/\\(text|texttt|mbox)\{((?:[^{}\\]|\\.|\{(?:[^{}\\]|\\.|\{[^{}]*\})*\})*)\}/g, (raw, command: string, value: string) => {
      const parts = value.split(/(?<!\\)\$/);
      if (parts.length % 2 === 0) return raw;
      return parts.map((part, index) => {
        if (index % 2) return part;
        const text = part.replace(/\\(?:[A-Za-z]+|.)|[\^_]/g, char =>
          char === "_" ? "\\_" : char === "^" ? "\\textasciicircum{}" : char);
        return part || parts.length === 1 ? "\\" + (command === "mbox" ? "text" : command) + "{" + text + "}" : "";
      }).join("");
    });
}

function normalizeLatexDisplays(input: string, language?: string) {
  const math = /(`+)[^\r\n]*?\1|\$\$((?:(?!\$\$|\n[ \t]*\n[ \t]*#)[\s\S])+?)\$\$/g;
  function render(text: string) {
    return text.replace(math, (raw, _code: string | undefined, equation: string | undefined) => {
      if (!equation || (!equation.includes("\n") && !/\\begin\{(?:equation|align|eqnarray)\*?\}/.test(equation))) return raw;
      const labels = [...equation.matchAll(/\\eqlabel\{([\w.:-]+)\}/g)];
      const anchors = labels.map(label => '<a id="eq:' + label[1] + '"></a>\n\n').join("");
      const body = normalizeEquationArrays(equation).replace(/\\eqlabel\{[\w.:-]+\}/g, "")
        .replace(/\\(?:begin|end)\{equation\*?\}/g, "")
        .replace(/`([A-Za-z][A-Za-z0-9_.()[\]]*)`/g, "\\mathtt{$1}").trim();
      return "\n\n" + anchors + "$$\n" + body + "\n$$\n\n";
    });
  }
  const parts: string[] = [];
  let pending: string[] = [];
  let fence: string | undefined;
  const lines = input.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const marker = fenceMarker.exec(line);
    if (fence) {
      parts.push(line);
      if (marker && !marker[2].trim() && marker[1].startsWith(fence)) fence = undefined;
    } else if (marker) {
      parts.push(render(pending.join("\n")), line);
      fence = marker[1];
      pending = [];
    } else {
      const inlineOutput = /^\s*\\begin\{(stdout|verbatim)\}(.*?)\\end\{\1\}\s*(?:%[^\r\n]*)?$/.exec(line);
      if (inlineOutput) {
        parts.push(render(pending.join("\n")), "\n" + codeFence(inlineOutput[2], "text") + "\n");
        pending = [];
        continue;
      }
      const environment = /^\s*\\begin\{(code|stdout|verbatim)\}\s*(?:%[^\r\n]*)?$/.exec(line);
      const end = environment ? lines.findIndex((candidate, next) => next > index &&
        candidate.trim().replace(/%.*$/, "").trim() === "\\end{" + environment[1] + "}") : -1;
      if (environment && end > index) {
        parts.push(render(pending.join("\n")), "\n" +
          codeFence(lines.slice(index + 1, end).join("\n"), environment[1] === "code" ? language?.toLowerCase() ?? "text" : "text") + "\n");
        pending = [];
        index = end;
      } else pending.push(line);
    }
  }
  parts.push(render(pending.join("\n")));
  return parts.join("\n");
}

function latexFigureRows(lines: string[]) {
  const cells = [];
  for (const line of lines) {
    const content = line.trim().replace(/\s*\\\\(?:\[[^\]]+\])?\s*$/, "");
    if (!content) continue;
    const image = /^\\includegraphics(?:\[[^\]]*\])?\{([^{}]+)\}$/.exec(content);
    const annotation = /^\\multicolumn\{1\}\{c\}\{(\$[^$]+\$|\\texttt\{[^{}]+\}|)\}$/.exec(content);
    if (image) cells.push("!" + referenceLink(image[1], "教材配图"));
    else if (annotation) {
      if (annotation[1]) cells.push(annotation[1].replace(/^\\texttt\{([^{}]+)\}$/, "`$1`"));
    } else return;
  }
  if (cells.some(cell => cell.startsWith("!["))) return cells.join("\n\n");
}

const odsSourceImports = new Map([
  ["cpp:ods/array.a.length", "../cpp/array.h"],
  ["cpp:ods/array.array(len)", "../cpp/array.h"],
  ["cpp:ods/array.operator[]", "../cpp/array.h"],
  ["cpp:ods/array.operator=", "../cpp/array.h"],
  ["cpp:ods/FastArrayStack.add(i,x).remove(i).resize()", "../cpp/FastArrayStack.h"],
  ["cpp:ods/SLList.Node", "../cpp/SLList.h"],
  ["cpp:ods/DLList.Node", "../cpp/DLList.h"],
  ["cpp:ods/SEList.BDeque", "../cpp/SEList.h"],
  ["cpp:ods/SEList.Node", "../cpp/SEList.h"],
  ["cpp:ods/SEList.n.dummy", "../cpp/SEList.h"],
  ["cpp:ods/SEList.Location", "../cpp/SEList.h"],
  ["cpp:ods/SEList.getLocation(i,ell)", "../cpp/SEList.h"],
  ["cpp:ods/SEList.add(x)", "../cpp/SEList.h"],
  ["pcode:ods/SEList.get_location(i)", "../python/ods/selist.py"],
  ["pcode:ods/SEList.append(x)", "../python/ods/selist.py"],
  ["cpp:ods/BinaryTree.BTNode", "../cpp/BinaryTree.h"],
  ["cpp:ods/BinarySearchTree.remove(u)", "../cpp/BinarySearchTree.h"],
  ["pcode:ods/BinarySearchTree.remove_node(u)", "../python/ods/binarysearchtree.py"],
  ["java:junk/Point3D.x0.hashCode()", "../java/junk/Point3D.java"],
  ["cpp:ods/Point3D.hashCode()", "../cpp/Point3D.h"],
  ["pcode:ods/Point3d.hashCode()", "../python/ods/point3d.py"],
  ["java:junk/GeomVector.hashCode()", "../java/junk/GeomVector.java"],
  ["cpp:ods/GeomVector.hashCode()", "../cpp/GeomVector.h"],
  ["pcode:ods/GeomVector.hashCode()", "../python/ods/geomvector.py"],
]);

const odsClassImports = new Map([
  ...["FastSqrt", "SkiplistSSet", "SkiplistList", "Treap", "RedBlackTree", "Algorithms",
    "BinaryHeap", "AdjacencyMatrix", "AdjacencyLists", "BTree"].map(name => ["cpp:ods/" + name, "../cpp/" + name + ".h"] as const),
  ...["Algorithms", "AdjacencyLists", "BTree"].map(name => ["pcode:ods/" + name, "../python/ods/" + name.toLowerCase() + ".py"] as const),
]);

function odsImportPath(language: string, name: string) {
  const key = language + ":" + name;
  return odsSourceImports.get(key) ?? odsClassImports.get(key.split(".", 1)[0]);
}

function odsBinaryTable(lines: string[]) {
  const start = lines.findIndex(line => /^\\begin\{tabular\}\{\|lr@\{\}r\|\}\\hline$/.test(line.trim()));
  if (start < 0) return;
  const body = lines.slice(start + 1, -1).join(" ")
    .replace(/\\multicolumn\{1\}\{@\{\}l\|\}\{(\\texttt\{[01]+\})\}/g, "$1");
  const rows = body.split(/\\\\(?:\\hline)?/).map(row => row.trim()).filter(Boolean)
    .map(row => row.split("&").map(cell => cell.trim()));
  if (rows.length !== 6 || rows.some(row => row.length !== 3 || row.slice(1).some(cell => cell && !/^\\texttt\{[01]+\}$/.test(cell)))) return;
  return ["| 数值或表达式 | 高位 | 低位 |", "| --- | --- | --- |", ...rows.map(row => {
    const cells = row.map(cell => cell.replace(/(^|\s)\\texttt\{([^{}]+)\}(?=\s|$)/g, "$1`$2`").replace(/\|/g, "\\|"));
    return "| " + cells.join(" | ") + " |";
  })].join("\n");
}

export function normalizeReaderMarkdown(input: string, resolveLabel?: (label: string) => string | undefined,
  contents: { title: string; source_url: string }[] = [], format?: string, codeLanguage?: string, latexContext?: string,
  figureAnchors?: ReadonlyMap<string, string>, bookdownTables?: Readonly<Record<string, string>>) {
  let text = input;
  const frontmatter = frontmatterBlock.exec(text);
  if (frontmatter && frontmatterFields.test(frontmatter[1])) text = text.slice(frontmatter[0].length);
  const latexLabel = (label: string, kind?: string) => kind ? kind + ":" + label : label;
  const latexLabels = new Set(format === "latex" ?
    [...(latexContext ?? text).matchAll(/\\(?:(chap|sec|fig|tab|thm|lem|exc|eq))?label\{([\w.:-]+)\}/g)].map(match => latexLabel(match[2], match[1])) : []);
  const recoveredFigureAnchors = new Map([...figureAnchors ?? []].filter(([, anchor]) => !latexLabels.has(anchor)));
  for (const anchor of recoveredFigureAnchors.values()) latexLabels.add(anchor);
  if (format === "latex") text = normalizeLatexDisplays(text, codeLanguage);
  const bookdownLabels = new Set<string>();
  if (format === "bookdown") {
    for (const match of text.matchAll(/^ *`{3,}(\{r\b[^\r\n]*\})\r?\n([\s\S]*?)^ *`{3,}[ \t]*$/gm)) {
      const chunk = bookdownChunk(match[1], match[2]);
      if (chunk?.label) bookdownLabels.add((chunk.type === "figure" ? "fig:" : "tab:") + chunk.label);
    }
  }
  function latexReference(label: string, kind?: string) {
    const reference = latexLabel(label, kind);
    const type = kind ?? reference.split(":")[0];
    const description = "原书" + (latexReferenceNames[type] ?? "引用");
    const target = latexLabels.has(reference) ? "#" + reference : resolveLabel?.(reference);
    return target ? referenceLink(target, description) : description + "（" + label + "）";
  }
  const lines = text.split(/\r?\n/);
  const result: string[] = [];
  const containers: Container[] = [];
  const footnotes: string[] = [];
  let fence: string | undefined;
  let d2lGroup = false;
  let latexLayoutDepth = 0;
  let displayMath = false;
  const latexLists: string[] = [];
  let latexExercises = 0;
  function emit(value: string) { result.push("", value, ""); }
  function closeContainer() {
    const item = containers.pop();
    if (!item) return;
    emit((item.tabOpen ? "</div>\n\n" : "") + item.close);
  }
  for (let index = 0; index < lines.length; index++) {
    let line = lines[index];
    const tick = fenceMarker.exec(line);
    if (fence) {
      result.push(line);
      if (tick && tick[1][0] === fence[0] && tick[1].length >= fence.length && !tick[2].trim()) fence = undefined;
      continue;
    }
    if (tick) {
      const info = tick[2].trim();
      if (format === "bookdown" && /^\{r\b/.test(info)) {
        const end = lines.findIndex((candidate, next) => {
          const marker = next > index && fenceMarker.exec(candidate);
          return marker && marker[1][0] === tick[1][0] && marker[1].length >= tick[1].length && !marker[2].trim();
        });
        if (end > index) {
          const original = lines.slice(index + 1, end).join("\n");
          const chunk = bookdownChunk(info, original, bookdownTables);
          if (chunk?.type === "figure") {
            const image = "!" + referenceLink(chunk.reference, chunk.caption || "教材配图");
            const caption = chunk.caption ? "\n\n" + escapeHtml(chunk.caption) : "";
            emit((chunk.label ? '<a id="fig:' + chunk.label + '"></a>\n\n' : "") + image + caption);
          } else if (chunk?.type === "table") {
            if (chunk.label) emit('<a id="tab:' + chunk.label + '"></a>');
            if (chunk.html) emit(chunk.html);
            emit(referenceLink(chunk.reference, chunk.html ? "下载原表 CSV" : chunk.caption || "下载原表 CSV"));
          } else if (chunk?.type !== "setup") {
            emit(codeFence(original, "r"));
          }
          index = end;
          continue;
        }
      }
      const directive = /^(?:\{([\w-]+)\}|(toc|eval_rst))\s*(.*)$/.exec(info);
      if (directive) {
        const end = lines.findIndex((next, nextIndex) => {
          if (nextIndex <= index) return false;
          const closing = fenceMarker.exec(next);
          return closing && closing[1][0] === tick[1][0] && closing[1].length >= tick[1].length && !closing[2].trim();
        });
        if (end > index) {
          const converted = directive[1] === "tableofcontents"
            ? contents.map(item => "- " + referenceLink(item.source_url, item.title)).join("\n")
            : mystBlock(directive[1] ?? directive[2], directive[3], lines.slice(index + 1, end));
          if (converted !== null) { emit(converted); index = end; continue; }
        }
      }
      fence = tick[1];
      result.push(line);
      continue;
    }

    if (displayMath) {
      const closing = /(?<!\\)\$\$[ \t]*$/.exec(line);
      if (closing) {
        if (closing.index) result.push(line.slice(0, closing.index));
        result.push("$$");
        displayMath = false;
      } else result.push(line);
      continue;
    }
    const mathStart = /^ {0,3}\$\$(?!\$)(.*)$/.exec(line);
    if (mathStart && !/(?<!\\)\$\$/.test(mathStart[1])) {
      const boundary = lines.findIndex((candidate, next) => next > index &&
        (/(?<!\\)\$\$[ \t]*$/.test(candidate) || fenceMarker.test(candidate) || /^#{1,6}\s/.test(candidate)));
      if (boundary > index && /(?<!\\)\$\$[ \t]*$/.test(lines[boundary])) {
        result.push("$$");
        if (mathStart[1].trim()) result.push(mathStart[1]);
        displayMath = true;
        continue;
      }
    }
    if (format === "latex" || format === "jekyll") {
      line = line.split(/(`+[^\r\n]*?`+)/g).map((part, i) => i % 2 ? part :
        part.replace(/(?<!\\)\\\(([^$\r\n]+?)\\\)/g, (_match, formula: string) => "$" + formula.trim() + "$")).join("");
    }
    if (format === "bookdown") {
      line = line.split(/(`+[^\r\n]*?`+)/g).map((part, i) => i % 2 ? part : part
        .replace(/(?<![\\\w$])\$(sp|fp|ra)(?![\w$])(?=[\p{Script=Han}，。；）])/gu, "`$$$1`")
        .replace(/\\@ref\(((?:fig|tab):[\w.-]+)\)/g, (_raw, label: string) =>
          bookdownLabels.has(label) ? referenceLink("#" + label, label.split(":")[1]) : resolveLabel?.(label)
            ? referenceLink(resolveLabel(label)!, label.split(":")[1]) : "（" + label.split(":")[1] + "）")
      ).join("");
    }
    if (format === "latex") {
      const presentation = /^(\s*)\\(begin|end)\{(document|center|columns?|frame)\}(?:<[^>\r\n]*>)?((?:\[[^\]\r\n]*\]|\{[^{}\r\n]*\})*)[ \t]*/.exec(line);
      if (presentation) {
        const [, indent, action, environment, options] = presentation;
        const anchor = environment === "frame" && action === "begin" ? /(?:\[|,)\s*label=([\w.:-]+)(?=[,\]])/.exec(options)?.[1] : undefined;
        if (anchor && !latexLabels.has(anchor)) emit('<a id="' + anchor + '"></a>');
        line = indent + line.slice(presentation[0].length);
        if (!line.trim() || line.trimStart().startsWith("%")) continue;
      }
      const trimmed = line.trim();
      const scaledImage = /(!\[[^\]]*\]\([^)\n]+\))\{(?:width|height)="(?:\\{1,2}(?:Half|Height|QuarterHeight|FifthHeight)?ScaleIfNeeded|\d+(?:\.\d+)?(?:em|ex|px|pt|in|cm|mm|%)|[.\d]+\\{1,2}(?:textwidth|linewidth))"\}/g;
      function emitFigureAnchors(value: string) {
        for (const [, reference] of value.matchAll(/!\[[^\]]*\]\(([^)\n]+)\)/g)) {
          const anchor = recoveredFigureAnchors.get(reference);
          if (anchor) emit('<a id="' + escapeHtml(anchor) + '"></a>');
        }
      }
      emitFigureAnchors(trimmed);
      if (/^:{3,} center$/.test(trimmed) && /^\s*-{3,}\s*$/.test(lines[index + 1] ?? "")) {
        const isImage = /^\s*!\[[^\]]*\]\([^)]+\)(?:\{[^}]+\})?\s*$/;
        let end = index + 2;
        while (isImage.test(lines[end] ?? "")) end++;
        if (end > index + 2 && /^\s*-{3,}\s*$/.test(lines[end] ?? "") && /^\s*:{3,}\s*$/.test(lines[end + 1] ?? "")) {
          for (const image of lines.slice(index + 2, end)) {
            emitFigureAnchors(image);
            emit(image.trim().replace(scaledImage, "$1"));
          }
          index = end + 1;
          continue;
        }
      }
      if (latexLayoutDepth > 0 || /^\\fancypagestyle\{/.test(trimmed)) {
        latexLayoutDepth += [...line.matchAll(/(?<!\\)[{}]/g)].reduce((depth, [brace]) => depth + (brace === "{" ? 1 : -1), 0);
        continue;
      }
      if (/^\\mode<[^>]+>\{\\maketitle\}\s*$|^\\(?:tableofcontents|pagebreak)\s*$|^\\(?:vspace\*?|addcontentsline|setlength|addtolength|newlength|setcounter|pagenumbering)\{/.test(trimmed)) continue;
      if (/^\\(?:begin|end)\{exercise\}\s*(?:%.*)?$/.test(trimmed)) {
        if (trimmed.startsWith("\\begin")) emit("#### 练习 " + ++latexExercises);
        continue;
      }
      const list = /^\\(begin|end)\{(itemize|enumerate|description)\}(?:\s*\\(?:vspace\*?\{[^{}]+\}|pause))*\s*(?:%.*)?$/.exec(trimmed);
      if (list) {
        if (list[1] === "begin") latexLists.push(list[2]);
        else latexLists.pop();
        result.push("");
        continue;
      }
      const item = /^\\item(?:\[([^\]]+)\])?\s+(.+)$/.exec(trimmed);
      if (item && latexLists.length) line = "   ".repeat(latexLists.length - 1) +
        (latexLists.at(-1) === "enumerate" ? "1. " : "- ") + (item[1] ? "**" + item[1] + "** " : "") + item[2];
      const columnRules = /^ {2,}(?:-{3,} +)+-{3,}\s*$/.test(lines[index + 1] ?? "") ? lines[index + 1] : "";
      if (columnRules && line.startsWith(" ")) {
        const columns = [...columnRules.matchAll(/-+/g)].map(rule => rule.index);
        const row = (value: string) => "| " + columns.map((start, position) =>
          value.slice(start, columns[position + 1]).trim().replace(scaledImage, "$1").replace(/\|/g, "\\|")).join(" | ") + " |";
        const end = lines.findIndex((value, next) => next > index + 1 && !/^ {2,}\S/.test(value));
        if (end > index + 2) {
          lines.slice(index + 2, end).forEach(emitFigureAnchors);
          emit([row(line), "| " + columns.map(() => "---").join(" | ") + " |",
            ...lines.slice(index + 2, end).map(row)].join("\n"));
          index = end - 1;
          continue;
        }
      }
      const boxedTable = /^\\resizebox\{[\d.]*\\(?:textwidth|linewidth)\}\{!\}\{\s*$/.test(trimmed) &&
        lines.slice(index + 1, index + 4).some(value => value.trim().startsWith("\\begin{tabular}"));
      if (trimmed === "\\centering{\\begin{tabular}{@{}l@{}}") {
        const end = lines.findIndex((value, next) => next > index && value.trim() === "\\end{tabular}}");
        const figures = end > index ? latexFigureRows(lines.slice(index + 1, end)) : undefined;
        if (figures) {
          emitFigureAnchors(figures);
          emit(figures);
          index = end;
          continue;
        }
      }
      const environment = boxedTable ? "tabular" : /^\\begin\{(tikzpicture|tabular)\}/.exec(trimmed)?.[1];
      if (environment) {
        const end = lines.findIndex((value, next) => next > index && value.trim().startsWith("\\end{" + environment + "}"));
        if (end > index) {
          const original = lines.slice(index, end + 1);
          const table = codeLanguage === "Java" && environment === "tabular" ? odsBinaryTable(original) : undefined;
          emit(table ?? ("<details>\n<summary>" + (environment === "tikzpicture" ? "查看原图源码" : "查看原表源码") +
            "</summary>\n\n" + codeFence(original.join("\n"), "latex") + "\n\n</details>"));
          index = end;
          continue;
        }
      }
      const sourceCode = /^\\inputminted(?:\[[^\]]*\])?\{[^}]+\}\{([^}]+)\}\s*$/.exec(trimmed);
      if (sourceCode) { emit(referenceLink(sourceCode[1], "阅读示例源码")); continue; }
      const slideTitle = /^\\frametitle\{([^{}]+)\}\s*$/.exec(trimmed);
      if (slideTitle) { emit("**" + slideTitle[1] + "**"); continue; }
      const codeImport = /^\\(java|cpp|pcode)import\{([^{}]+)\}$/.exec(trimmed);
      const codeSource = codeImport && odsImportPath(codeImport[1], codeImport[2]);
      if (codeSource) { emit(referenceLink(codeSource, codeSource.split("/").at(-1))); continue; }
      const imports = [...trimmed.matchAll(/\\(java|cpp|pcode)import\{([^{}]+)\}/g)];
      if (imports.length > 1 && !trimmed.replace(/\\(?:java|cpp|pcode)import\{[^{}]+\}/g, "").trim()) {
        const paths = imports.map(([, language, name]) => odsImportPath(language, name));
        if (paths.every(path => path !== undefined)) {
          emit([...new Set(paths)].map(path => referenceLink(path!, path!.split("/").at(-1))).join(" · "));
          continue;
        }
      }
      const slideLabel = /^\\(chap|sec|fig|tab|thm|lem|exc)?label\{([\w.:-]+)\}\s*$/.exec(trimmed);
      if (slideLabel) { emit('<a id="' + latexLabel(slideLabel[2], slideLabel[1]) + '"></a>'); continue; }
      line = line.replace(scaledImage, "$1")
        .replace(/(`+)[^\r\n]*?\1|\\verb\*?([^\s\w])([^\r\n]*?)\2/g,
          (raw, existing: string | undefined, _separator: string, content: string) => {
          if (existing) return raw;
          const delimiter = "`".repeat(1 + Math.max(0, ...Array.from(content.matchAll(/`+/g), match => match[0].length)));
          return delimiter + (content.startsWith("`") || content.endsWith("`") ? " " + content + " " : content) + delimiter;
          })
        .replace(/^(\s*)\\centering\{(\\includegraphics(?:\[[^\]]*\])?\{[^{}]+\})\}[ \t]*$/, "$1$2")
        .replace(/`\\(log|ln|lg)\s*`\{=latex\}`(\([^`\r\n]+\))`/g, (_raw, operator: string, args: string) => "$\\" + operator + args + "$")
        .replace(/`in\.``intValue\(x\)`/g, "`in.intValue(x)`")
        .replace(/`\\javaimport\{junk\/Simple\.snippet\(\)\}`\{=latex\} +`\\cppimport\{ods\/Simple\.snippet\(\)\}`\{=latex\} */g,
          raw => codeLanguage === "Java" ? "\n\n" + codeFence(
            "public static void snippet() {\n\tfor (int i = 0; i < n; i++)\n\t\ta[i] = i;\n}", "java") + "\n\n" : raw)
        .replace(/`\\(java|cpp|pcode)import\{([^{}\r\n]+)\}`(?:\{=latex\})?/g, (raw, language: string, name: string) => {
          const path = odsImportPath(language, name);
          return path ? referenceLink(path, path.split("/").at(-1)) : raw;
        })
        .replace("\\texttt{hash}($x$_1)", "\\texttt{hash}(\\texttt{x}_1)")
        .replace(/`\\(?:index|newlength|setlength|addtolength|noindent)\b[^`]*`\{=latex\}/g, "")
        .replace(/`\\hspace\*?\{[^{}]+\}`\{=latex\}/g, " ")
        .replace(/`(\\index\{[^`]*\})`/g, (raw, command: string) => removeTexIndex(command) ? raw : "")
        .replace(/`\\(LaTeX|TeX|lang)(?:\{\})?\s*`(?:\{=latex\})?/g, (raw, name: string) => name === "lang" ? codeLanguage ?? raw : name)
        .replace(/^`\\noindent\s*`/, "")
        .replace(/`\\inlineslide\{([\w.:-]+)\}\{\}`\{=latex\}/g, (_match, label: string) =>
          referenceLink("#" + label, "查看讲义配图与示例"))
        .replace(/`\\(chap|sec|fig|tab|thm|lem|exc)?label\{([\w.:-]+)\}`\\?\{=latex\\?\}/g, (_match, kind: string | undefined, label: string) =>
          '<a id="' + latexLabel(label, kind) + '"></a>')
        .replace(/`\\(?:autoref|ref)\{([\w.:-]+)\}`\\?\{=latex\\?\}/g, (_match, label: string) =>
          latexReference(label))
        .replace(/`\\myeqref\{([\w.:-]+)\}`(?:\\?\{=latex\\?\})?/g, (_match, label: string) =>
          latexReference(label, "eq"))
        .replace(/`\\(chap|sec|[fF]ig|tab|thm|lem|exc)ref\{([\w.:-]+)\}`(?:\\?\{=latex\\?\})?/g, (_match, kind: string, label: string) =>
          latexReference(label, kind.toLowerCase()))
        .replace(/(?:[ \u00a0]+on page)?[ \u00a0]*`\\pageref\{([\w.:-]+)\}`\\?\{=latex\\?\}/g, (_raw, label: string) =>
          latexLabels.has(label) || resolveLabel?.(label) ? " " + latexReference(label) : "")
        .replace(/`\\etal(?:\{\})?`(?:\{=latex\})?/g, "*et al.*")
        .split(/(`+[^\r\n]*?`+|\$\$[^$\r\n]+\$\$|\$[^$\r\n]+\$)/g).map((part, index) => index % 2 ? part : part
        .replace(/\[(@[\w-]+[^\]\r\n]*)\]/g, (raw, citations: string) =>
          codeLanguage === "Java" ? referenceLink("ods.bib", "参考文献：" + citations.replaceAll("@", "")) : raw)
        .replace(/\\(?:hfill|hspace\*?\{[^}]*\}|noindent)\s*/g, "")
        .replace(/\\(?:rowcolors(?:\[[^\]]*\])?\{\d+\}\{[^{}]*\}\{[^{}]*\}|rowcolor\{[^{}]*\}|renewcommand\{\\arraystretch\}\{[\d.]+\})/g, "")
        .replace(/\\(?:scriptsize|footnotesize)(?=\s|https?:)/g, "")
        .replace(/\\inlineslide\{([\w.:-]+)\}\{\}/g, (_match, label: string) =>
          latexLabels.has(label) ? referenceLink("#" + label, "查看讲义配图与示例") : "讲义配图与示例")
        .replace(/\\pause\b|\\onslide<[^>]*>(?!\{)/g, "")
        .replace(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g, (_match, path: string) => "!" + referenceLink(path, "教材配图"))
        .replace(/\\href\{(https?:\/\/[^{}]+)\}\{([^{}]+)\}/g, (_match, href: string, label: string) => referenceLink(href, label))
        .replace(/\\url\{(https?:\/\/[^{}]+)\}/g, (_match, href: string) => referenceLink(href))
        .replace(/\\(chap|sec|fig|tab|thm|lem|exc)?label\{([\w.:-]+)\}/g, (_match, kind: string | undefined, label: string) =>
          '<a id="' + latexLabel(label, kind) + '"></a>')
        .replace(/\\(chap|sec|[fF]ig|tab|thm|lem|exc)ref\{([\w.:-]+)\}/g, (_match, kind: string, label: string) =>
          latexReference(label, kind.toLowerCase()))
        .replace(/\\(?:LaTeX|TeX)\b(?:\\(?=\s|$))?/g, token => token.replaceAll("\\", ""))
        .replace(/\\lang\b(?:\{\}|\\(?=\s|$))?/g, token => codeLanguage ?? token)
        .replace(/\\texttt\{([^{}]+)\}/g, "`$1`")
        .replace(/\\textbf\{([^{}]+)\}/g, "**$1**")
        .replace(/\\emph\{([^{}]+)\}/g, "*$1*")
      ).map((part, index) => index % 2 ? part : removeTexIndex(part)).join("");
    }
    const top = containers.at(-1);
    const trimmed = line.trim();
    const pandoc = /^(:{3,})\s+\{\.(toctree|meta)\b[^}]*\}$/.exec(trimmed);
    if (pandoc) {
      const end = lines.findIndex((value, next) => next > index && value.trim() === pandoc[1]);
      if (end > index) {
        if (pandoc[2] === "toctree" && !/\bhidden=/.test(trimmed)) {
          const entries = lines.slice(index + 1, end).flatMap(value => {
            const line = value.trim();
            const links = line.split(/[ \t]+/);
            return links.length > 2 && links.every(link => /^[a-z0-9][\w./-]*$/.test(link)) ? links : [value];
          });
          emit(mystBlock("toctree", "", entries) ?? "");
        }
        index = end;
        continue;
      }
    }
    const videoTag = /^\s*<iframe\b/i.test(line);
    if (videoTag) {
      const end = lines.findIndex((value, next) => next >= index && /<\/iframe>/i.test(value));
      if (end >= index) {
        const standalone = /^\s*<iframe\b([^>]*)>\s*<\/iframe>\s*$/i.exec(lines.slice(index, end + 1).join("\n"));
        const src = /\bsrc\s*=\s*["'](https:\/\/player\.vimeo\.com\/video\/[\w-]+(?:\?[^"']*)?)["']/i.exec(standalone?.[1] ?? "")?.[1];
        if (src) {
          emit(referenceLink(src, "观看配套视频"));
          index = end;
          continue;
        }
      }
    }
    if (/^:(?:bibliography):`[^\r\n`]+`$/.test(trimmed)) {
      emit(referenceLink(trimmed.split("`")[1], "下载参考文献（BibTeX）"));
      continue;
    }
    if (/^<ChapterLink\b/i.test(trimmed)) {
      const item = /^<ChapterLink\b[^>]*?\bhref=["']([^"']+)["'][^>]*>(.*?)<\/ChapterLink>$/i.exec(trimmed);
      if (item) {
        result.push("- " + referenceLink(item[1], item[2]));
        continue;
      }
    }
    if (/^\\(?:markboth\{[^{}]*\}\{[^{}]*\}|(?:newpage|cleardoublepage)(?:\{\})?)\s*$/.test(trimmed)) continue;
    if (/^>\s*:{3,}\s*[\w-]+/.test(trimmed)) {
      const quoted: string[] = [];
      let following = index;
      while (following < lines.length && /^ {0,3}>/.test(lines[following])) {
        quoted.push(lines[following++].replace(/^ {0,3}>[ \t]?/, ""));
      }
      emit(normalizeReaderMarkdown(quoted.join("\n"), resolveLabel, contents, format, codeLanguage).split("\n")
        .map(line => line ? "> " + line : ">").join("\n"));
      index = following - 1;
      continue;
    }
    const framework = d2lTab.exec(trimmed);
    if (framework) {
      if (!d2lGroup) { emit(blockTag("tabs", "框架示例")); d2lGroup = true; }
      emit(blockTag("tab", framework[1]));
      continue;
    }
    if (trimmed === ":end_tab:" && d2lGroup) {
      emit("</div>");
      let following = index + 1;
      while (following < lines.length && !lines[following].trim()) following++;
      if (!d2lTab.test(lines[following]?.trim() ?? "")) { emit("</div>"); d2lGroup = false; }
      continue;
    }
    const namedAnchor = /^:label:`([\w.-]+)`$/.exec(trimmed);
    if (namedAnchor) { emit('<a id="' + namedAnchor[1] + '"></a>'); continue; }
    const tab = /^(?:@tab(?:\:active)?|\:{3,}\s*tab)\s+(.+)$/.exec(trimmed);
    if (tab && top?.tabs) {
      if (top.tabOpen) emit("</div>");
      emit(blockTag("tab", tab[1].trim()));
      top.tabOpen = true;
      continue;
    }
    const marker = /^(?:(:{3,})\s*)(?:([\w-]+)(?:\{([^}]*)\})?|(\{\..*\}))?(?:[ \t]+(.*))?$/.exec(trimmed);
    if (marker) {
      const [, colons, name, attributes, classes, title = ""] = marker;
      if (!name && !classes) {
        while (containers.length && containers[containers.length - 1].width <= colons.length) {
          const width = containers[containers.length - 1].width;
          closeContainer();
          if (width === colons.length) break;
        }
        continue;
      }
      const kind = name?.toLowerCase() ?? "";
      if (["code-group", "code-tabs", "tabs", "tab-group"].includes(kind)) {
        emit(blockTag("tabs", title));
        containers.push({ close: "</div>", tabs: true, width: colons.length });
      } else if (kind === "single-choice" || kind === "multiple-choice") {
        const id = /(?:^|\s)#([\w-]+)/.exec(attributes ?? "")?.[1];
        emit('<div data-reader-block="' + kind + '"' + titleProperty(title) + (id ? ' id="' + id + '"' : "") + '>');
        containers.push({ close: "</div>", width: colons.length });
      } else if (Object.hasOwn(callouts, kind)) {
        let caption = title;
        if (!caption && /^:{3,}\s+title$/.test(lines[index + 1]?.trim() ?? "") &&
          /^:{3,}$/.test(lines[index + 3]?.trim() ?? "")) {
          const candidate = lines[index + 2].trim();
          if (candidate.toLowerCase() !== kind) caption = candidate;
          index += 3;
        }
        emit(calloutBlock(kind, caption === "{no-title}" ? "" : caption));
        containers.push({ close: kind === "details" || kind === "dropdown" ? "</details>" : "</div>", width: colons.length });
      } else {
        emit("<div>");
        if (title) result.push(title, "");
        containers.push({ close: "</div>", width: colons.length });
      }
      continue;
    }
    const option = /^::option\[(.*)\]\{(.*)\}$/.exec(trimmed);
    if (option && containers.length) {
      const explanation = /\bexplanation="((?:[^"\\]|\\.)*)"/.exec(option[2])?.[1] ?? "";
      const correct = /(?:^|\s)\.correct(?:\s|$)/.test(option[2].replace(/\bexplanation="(?:[^"\\]|\\.)*"/, ""));
      emit('<div data-reader-block="option" data-reader-explanation="' + escapeHtml(explanation.replace(/\\"/g, '"')) +
        '"' + (correct ? ' data-reader-correct="yes"' : "") + ">\n\n" + option[1] + "\n\n</div>");
      continue;
    }
    if (/^(?:\[\[toc\]\]|\[toc\]|\[\[_toc_\]\]|\{:\s*toc\s*\}|<!--\s*toc\s*-->)$/i.test(trimmed)) {
      emit(blockTag("toc") + "</div>");
      continue;
    }
    const vue = /^<(\/?)(CodeGroup|CodeGroupItem|Tabs|TabItem)\b([^>]*)>\s*$/i.exec(trimmed);
    if (vue) {
      const label = /(?:title|label)=["']([^"']+)["']/.exec(vue[3])?.[1];
      emit(vue[1] ? "</div>" : blockTag(/item$/i.test(vue[2]) ? "tab" : "tabs", label));
      continue;
    }
    const snippet = /^(?:<<<\s+|<!--\s*@include:\s*)(\S+?)(?:\s*-->|\s+\[[^\]]+\])?$/.exec(trimmed);
    if (snippet) {
      const request = snippet[1].replace(/\{[^{}]+\}$/, "");
      emit(referenceLink(request.replace(/^@\//, "/"), request));
      continue;
    }
    result.push(line.replace(/(`+).*?\1|(?<!\\)\^\[([^\]\r\n]+)\]|:(?:numref|ref|eq):`([\w.-]+)`/g, (whole, ticks, note, reference) => {
      if (ticks) return whole;
      if (reference) {
        const href = resolveLabel?.(reference);
        return href ? referenceLink(href, reference) : "`" + reference + "`";
      }
      const label = "reader-inline-" + (footnotes.length + 1);
      footnotes.push("[^" + label + "]: " + note);
      return "[^" + label + "]";
    }));
  }
  while (containers.length) closeContainer();
  return [...result, "", ...footnotes].join("\n");
}

export function reviewedMarkdownBlock(value: string) {
  return value.replace(/^:{3,}\s+(?:caption|proof|\{\.caption\b[^}\r\n]*\})[ \t]*\r?\n/, "")
    .replace(/(?:\r?\n:{3,}[ \t]*)+$/, "")
    .replace(/^\[\^[^\]\r\n]+\]:[ \t]*/, "");
}

export const readerSchema = {
  ...defaultSchema,
  clobberPrefix: "",
  strip: ["script", "style", "iframe", "object", "embed", "link", "meta", "template", "form", "source"],
  tagNames: [...(defaultSchema.tagNames ?? []).filter(tag => tag !== "source"), "caption", "figure", "figcaption", "mark", "wbr"],
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./, "math-inline", "math-display"], "dataReaderCode", "dataReaderLanguage", "dataReaderTitle"],
    div: ["dataReaderBlock", "dataReaderTitle", "dataReaderExplanation", "dataReaderCorrect"],
    details: ["open"],
    span: [["className", "math", "math-inline", "math-display"]],
    img: ["src", "alt", "title", "width", "height"],
    "*": ["id", "name", "title", "lang", "dir", "align", "start", "colSpan", "rowSpan", "checked", "dataReaderHeading", "dataReaderSymbol", "dataReaderSourceTitle"],
  },
};

export function remarkReaderContent() {
  return (root: Root) => {
    function walk(parent: Root | RootContent | PhrasingContent) {
      if (parent.type === "math" || parent.type === "inlineMath") {
        const value = normalizeReaderMath(parent.value);
        if (value !== parent.value) {
          parent.value = value;
          const code = parent.data?.hChildren?.[0];
          const text = code?.type === "element" ? code.children[0] : code;
          if (text?.type === "text") text.value = value;
        }
      }
      if (parent.type === "code") {
        const info = readerCodeInfo([parent.lang, parent.meta].filter(Boolean).join(" "));
        if (parent.lang) parent.lang = info.language || parent.lang;
        parent.data = { ...parent.data, hProperties: { dataReaderCode: "yes", dataReaderLanguage: info.language, dataReaderTitle: info.title } };
      }
      if (parent.type === "heading") {
        const first = parent.children[0];
        const last = parent.children.at(-1);
        const explicit = last?.type === "text" ? /\s*\{#([^}\s]+)(?:\s+[^}]+)?\}\s*$/.exec(last.value) : null;
        if (explicit && last?.type === "text") last.value = last.value.slice(0, explicit.index);
        else if (last?.type === "text" && /\s*\{-\}\s*$/.test(last.value)) {
          last.value = last.value.replace(/\s*\{-\}\s*$/, "");
          if (first?.type === "text") first.value = first.value.replace(/^\(PART\)\s+/i, "");
        }
        parent.data = { ...parent.data, hProperties: { ...parent.data?.hProperties, dataReaderHeading: "yes", ...(explicit && { id: explicit[1] }) } };
      }
      if (parent.type === "blockquote") githubAlert(parent);
      if ("children" in parent) for (const child of parent.children) walk(child);
    }
    walk(root);
  };
}

function githubAlert(node: Blockquote) {
  const paragraph = node.children[0];
  const text = paragraph?.type === "paragraph" ? paragraph.children[0] : undefined;
  if (text?.type !== "text") return;
  const label = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\r\n]+))?(?:\r?\n|$)/.exec(text.value);
  if (!label) return;
  const key = label[1].toLowerCase();
  (text as Text).value = text.value.slice(label[0].length);
  node.data = { ...node.data, hName: "div", hProperties: { dataReaderBlock: "callout-" + key, dataReaderTitle: label[2] || callouts[key] } };
}

export function readerAnchor(value: string, prefix = "lesson-") {
  let raw = value;
  try { raw = decodeURIComponent(raw); } catch { /* An encoded literal can still be a valid anchor. */ }
  const id = raw.replace(/[^\p{L}\p{M}\p{N}_.:@-]/gu, "-");
  return id.startsWith(prefix) ? id : prefix + id;
}

export function readerFragment(value: string, prefix: string) {
  const crossCell = /^cell-\d+-$/.test(prefix) && /^cell-\d+-.+/.test(value);
  return "#" + readerAnchor(value, crossCell ? "" : prefix);
}

export function readerText(node: Element | ElementContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  return node.tagName === "br" ? "\n" : node.children.map(readerText).join("");
}

export function isYouTubeUrl(value: unknown, includeThumbnail = false) {
  if (typeof value !== "string" || !/^(?:https?:)?\/\//i.test(value)) return false;
  const url = URL.parse(value, "https://example.invalid");
  const host = url?.hostname.toLowerCase().replace(/\.$/, "") ?? "";
  return ["youtube.com", "youtube-nocookie.com", "youtu.be", ...(includeThumbnail ? ["ytimg.com"] : [])]
    .some(domain => host === domain || host.endsWith("." + domain));
}

export function rehypeWithoutYouTube() {
  return (root: HtmlRoot) => {
    let removed = 0;
    const videoLabels = new WeakSet<HtmlRoot["children"][number]>();
    function clean(node: Element | HtmlRoot): void {
      node.children = node.children.flatMap((child): typeof node.children => {
        if (child.type !== "element" || child.tagName === "code" || child.tagName === "pre") return [child];
        const { tagName, properties } = child;
        if (tagName === "video" && isYouTubeUrl(properties.poster, true)) {
          delete properties.poster;
          removed++;
        }
        if (["img", "iframe", "embed", "source", "video", "object"].includes(tagName) &&
          isYouTubeUrl(properties.src ?? properties.data, tagName === "img")) {
          removed++;
          return [];
        }
        const before = removed;
        clean(child);
        if (tagName === "a" && isYouTubeUrl(properties.href)) {
          removed++;
          const text = readerText(child).trim();
          const hasImage = child.children.some(function isImage(part): boolean {
            return part.type === "element" && (part.tagName === "img" || part.children.some(isImage));
          });
          if (!hasImage && (!text || isYouTubeUrl(text) ||
            /^(?:观看(?:配套|教学)?视频|配套视频|教学录像|辅助视频|youtube|(?:watch |lesson |complementary |lecture )?video)[.。!！]?$/i.test(text))) return [];
          if (!hasImage) child.children.forEach(part => videoLabels.add(part));
          return child.children;
        }
        if (removed > before && ["tab", "tabs"].includes(String(properties.dataReaderBlock)) && !hasContent(child)) return [];
        if (removed > before && !child.children.some(part => part.type === "element" || (part.type === "text" && part.value.trim())) &&
          ["a", "p", "li", "ul", "ol"].includes(tagName) && !properties.id && !properties.name) return [];
        return [child];
      });
    }
    clean(root);
    function hasContent(node: Element | HtmlRoot): boolean {
      if (node.type === "element" && /^h[1-6]$|^iframe$|^script$/.test(node.tagName)) return false;
      if (node.type === "element" && ["img", "pre", "table"].includes(node.tagName)) return true;
      if (node.type === "element" && ["video", "audio", "source"].includes(node.tagName) && node.properties.src) return true;
      return node.children.some(child => !videoLabels.has(child) &&
        (child.type === "element" ? hasContent(child) : child.type === "text" && Boolean(child.value.trim())));
    }
    if (removed && !hasContent(root)) root.children.push({
      type: "element", tagName: "p", properties: {}, children: [{ type: "text", value: "原书本节为站外视频。站内没有对应正文。" }],
    });
  };
}

export function rehypeReaderAnchors({ prefix, headingIds, headingOffset = 0, outerTitle }: {
  prefix: string; headingIds?: string[]; headingOffset?: number; outerTitle?: string;
}) {
  return (root: HtmlRoot) => {
    const slugger = new GithubSlugger();
    const usedIds = new Set<string>();
    const toc: Element[] = [];
    const headings: { depth: number; id: string; title: string }[] = [];
    let index = 0;
    let firstHeading = true;
    const normalizedTitle = (title: string) => title.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
    function uniqueId(base: string) {
      let id = base;
      for (let suffix = 1; usedIds.has(id); suffix++) id = base + "-" + suffix;
      usedIds.add(id);
      return id;
    }
    function visit(node: Element | HtmlRoot) {
      if (node.type === "element") {
        const { properties, tagName } = node;
        const heading = /^h([1-6])$/.exec(tagName);
        const footnoteLabel = properties.id === "footnote-label";
        const raw = typeof properties.id === "string" ? properties.id : typeof properties.name === "string" ? properties.name : undefined;
        delete properties.name;
        if (heading && !footnoteLabel) {
          const title = readerText(node).trim();
          const sourceTitle = typeof properties.dataReaderSourceTitle === "string" ? properties.dataReaderSourceTitle : title;
          const localized = properties.dataReaderHeading === "yes" ? headingIds?.[index++] : undefined;
          const id = uniqueId(readerAnchor(raw || localized || slugger.slug(sourceTitle), prefix));
          properties.id = id;
          if (firstHeading && outerTitle && normalizedTitle(sourceTitle) === normalizedTitle(outerTitle)) {
            node.tagName = "span";
            node.children = [];
          } else if (title) headings.push({ depth: Number(heading[1]), id, title });
          firstHeading = false;
        } else if (raw) {
          properties.id = uniqueId(readerAnchor(raw, prefix));
        }
        if (heading && headingOffset && node.tagName !== "span") node.tagName = "h" + Math.min(6, Number(heading[1]) + headingOffset);
        delete properties.dataReaderHeading;
        delete properties.dataReaderSourceTitle;
        if (Array.isArray(properties.ariaDescribedBy)) {
          properties.ariaDescribedBy = properties.ariaDescribedBy.map(id => readerAnchor(String(id), prefix));
        }
        if (properties.dataReaderBlock === "toc") toc.push(node);
      }
      for (const child of node.children) if (child.type === "element") visit(child);
    }
    visit(root);
    for (const node of toc) {
      node.children = [{ type: "element", tagName: "ul", properties: {}, children: headings.map(({ id, title, depth }) => ({
        type: "element", tagName: "li", properties: { dataDepth: depth },
        children: [{ type: "element", tagName: "a", properties: { href: "#" + id }, children: [{ type: "text", value: title }] }],
      })) }];
    }
  };
}
