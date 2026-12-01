const markBindFacets = {
  what: "概念", why: "用途", how: "方法", when: "适用场景", introduction: "导读",
  summary: "小结", recap: "回顾", review: "复习", more: "进阶阅读", basic: "基础",
  intermediate: "进阶", notes: "说明", details: "详解", usage: "用法", examples: "示例",
};

/** @param {string} path @param {string} title */
export function textbookHeadingTitle(path, title) {
  if (!/\.rmd$/i.test(path)) return title;
  return title.replace(/^\(PART\)\s+/i, "").replace(/\s*\{(?:-|#[\w.:-]+)\}\s*$/, "").trim();
}

/** @param {{path: string, body: string}[]} chapters */
export function markBindResourcePaths(chapters) {
  return chapters.flatMap(({ path, body }) => {
    const directory = path.slice(0, path.lastIndexOf("/") + 1);
    const reference = /(?:^|\n)[ \t]*<include\b[^>]*\bsrc=["'](?:\.\/)?resourcesPanel\.md["'][^>]*\bboilerplate\b/i.test(body);
    const standalone = reference ? [{ chapter: path, path: directory + "resources.md" }] : [];
    const macros = [...body.matchAll(/^[ \t]*\{\{\s*show_git_tabs\(\s*(?:["'](_\d+)["'])?\s*\)\s*\}\}[ \t]*\r?$/gm)];
    const suffixes = [...new Set(macros.map(match => match[1] ?? ""))];
    const tabs = suffixes.flatMap(suffix => ["sourcetree", "cli"].map(tool => ({
      chapter: path, path: directory + tool + suffix + ".md", inline: true,
    })));
    return [...standalone, ...tabs];
  });
}

// These directories contain sections of the surrounding topic in the
// upstream MarkBind book. A real parent text.md must exist before folding.
/** @param {string | undefined} format @param {{ path: string }[]} chapters */
export function textbookStructure(format, chapters) {
  /** @type {Map<string, string>} */
  const root = new Map();
  /** @type {Map<string, string[]>} */
  const parts = new Map();
  if (format !== "markbind") return { root, parts };
  const known = new Set(chapters.map(chapter => chapter.path));
  for (const { path } of chapters) {
    if (path.startsWith("combined/exercises/") && known.has("combined/exercises.md")) {
      root.set(path, "combined/exercises.md");
      continue;
    }
    const segments = path.split("/");
    const file = segments.pop();
    if (!segments.length || segments[0] === "about" || segments[0] === "common" || segments[0] === "combined") continue;
    if (file === "text.md" && !Object.hasOwn(markBindFacets, segments.at(-1))) continue;
    if (file === "text.md") segments.pop();
    while (segments.length) {
      const owner = segments.join("/") + "/text.md";
      if (known.has(owner)) {
        root.set(path, owner);
        break;
      }
      segments.pop();
    }
  }
  for (const { path } of chapters) {
    let owner = root.get(path);
    if (!owner) continue;
    while (root.has(owner)) owner = root.get(owner);
    root.set(path, owner);
    const siblings = parts.get(owner) ?? [];
    siblings.push(path);
    parts.set(owner, siblings);
  }
  return { root, parts };
}

/** @param {string} path @param {string} title */
export function markBindPartTitle(path, title) {
  const segments = path.split("/");
  if (path.startsWith("combined/exercises/")) return "综合练习";
  if (/^q-/.test(segments.at(-1))) return "练习";
  if (/^example[-.]/.test(segments.at(-1))) return "代码示例";
  if (segments.at(-1) === "exercises.md") return "配套练习";
  return Object.hasOwn(markBindFacets, segments.at(-2)) ? markBindFacets[segments.at(-2)] : title;
}

/** @param {string} contents @param {{path: string}} row @param {{path: string, title: string, source_url: string}[]} chapters */
export function jupyterBookSectionLinks(contents, row, chapters) {
  const actual = new Map(chapters.map(chapter => [
    chapter.path.replace(/^jupyter-book\//, "").replace(/\.(?:md|py)$/i, ""), chapter,
  ]));
  const entries = [...contents.matchAll(/^( *)(?:- file:) ([\w./-]+)[ \t]*\r?$/gm)]
    .map(([, indent, file]) => ({ depth: indent.length, chapter: actual.get(file.replace(/^jupyter-book\/|\.(?:md|py)$/gi, "")) }));
  const chapterIndex = entries.findIndex(entry => entry.chapter?.path === row.path);
  if (chapterIndex < 0) {
    const root = /^root: ([\w./-]+)[ \t]*\r?$/m.exec(contents)?.[1];
    return actual.get(root ?? "")?.path === row.path ? entries.filter(entry => entry.depth <= 2).flatMap(entry => entry.chapter ?? []) : [];
  }
  const depth = entries[chapterIndex].depth;
  const children = [];
  for (const entry of entries.slice(chapterIndex + 1)) {
    if (entry.depth <= depth) break;
    if (entry.depth === depth + 2 && entry.chapter) children.push(entry.chapter);
  }
  return children;
}
