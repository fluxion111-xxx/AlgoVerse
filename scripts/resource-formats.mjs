import { posix } from "node:path";

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const remote = /^https?:\/\//i;

function resolvePath(chapter, reference, root = "") {
  const path = reference.startsWith("/") ?
    posix.join(root, reference.slice(1)) : posix.join(posix.dirname(chapter), reference);
  if (path === ".." || path.startsWith("../") || path.startsWith("/")) {
    throw new Error("Reference outside the pinned tree: " + reference);
  }
  return path;
}

function rstHeadings(lines) {
  const headings = [];
  for (let i = 1; i < lines.length; i++) {
    const title = lines[i - 1].trimEnd();
    const adornment = /^([=\-~^+"*])\1{2,}\s*$/.exec(lines[i]);
    if (adornment && title && !/^\s|^\.\.|^[=\-~^+"*]+$/.test(title)) {
      const level = Math.max(1, "=-~^\"*+".indexOf(adornment[1]) + 1);
      headings.push({ title, level });
    }
  }
  return headings;
}

function rstContents(lines) {
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const directive = /^(\s*)\.\. toctree::\s*$/.exec(lines[i]);
    if (!directive) continue;
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j];
      if (!next.trim()) continue;
      if (next.search(/\S/) <= directive[1].length) break;
      const entry = next.trim();
      if (entry === ":glob:" || entry === ":reversed:") throw new Error("Unsupported toctree expansion");
      if (!entry.startsWith(":")) entries.push(/<([^<>]+)>$/.exec(entry)?.[1] ?? entry);
    }
  }
  return entries;
}

function rstBook(source, tree, addAttachment, imageReference) {
  const root = posix.dirname(source.contents);
  const visited = new Set();
  const chapters = [];
  const chapterPaths = new Set(tree.paths);
  function visit(path) {
    if (visited.has(path)) return;
    visited.add(path);
    const bytes = tree.read(path);
    const body = utf8.decode(bytes);
    const lines = body.split(/\r?\n/);
    const headings = rstHeadings(lines);
    const images = [];
    const references = body.matchAll(/^[ \t]*\.\. (?:\|[^|]+\| )?(image|figure|literalinclude|include)::[ \t]+(\S+)/gm);
    for (const [, kind, reference] of references) {
      const target = remote.test(reference) ? reference : resolvePath(path, reference, root);
      if (kind === "image" || kind === "figure") {
        images.push(imageReference(reference, target));
      } else {
        if (remote.test(target) || !target.startsWith(root === "." ? "" : root + "/")) {
          throw new Error("Review included file: " + target);
        }
        addAttachment(target, kind === "literalinclude" ? "code" : "companion");
      }
    }
    const title = headings[0]?.title ?? source.untitled?.[path];
    if (!title || !body.trim()) throw new Error("Incomplete reStructuredText section: " + path);
    chapters.push({ path, title, body, bytes, headings, images });
    for (const entry of rstContents(lines)) {
      if (entry === "self" || remote.test(entry)) continue;
      const local = resolvePath(path, entry, root);
      const target = local.endsWith(".rst") ? local : local + ".rst";
      if (!chapterPaths.has(target)) throw new Error("Broken toctree entry: " + target);
      visit(target);
    }
  }
  visit(source.contents);
  return chapters;
}

function cleanTex(source) {
  return source.replace(/(^|[^\\])%[^\r\n]*/g, "$1");
}

function latexBook(source, tree, addAttachment, imageReference) {
  const root = posix.dirname(source.contents);
  const paths = new Set(tree.paths);
  const master = cleanTex(utf8.decode(tree.read(source.contents)));
  const sections = [...master.matchAll(/\\include\{([^}]+)\}/g)]
    .map(([, reference]) => reference.replace(/-lang$/, ""))
    .filter(reference => !source.excludedSections.includes(reference))
    .map(reference => posix.join(root, reference + ".tex"));
  if (!sections.length || new Set(sections).size !== sections.length) throw new Error("Invalid LaTeX book contents");
  for (const path of source.supportFiles) addAttachment(path, "companion");
  for (const path of tree.paths) {
    if (path.startsWith(source.codeDirectory) && path.endsWith(".java")) addAttachment(path, "code");
  }

  return [source.contents, ...sections].map(path => {
    const bytes = tree.read(path);
    const body = utf8.decode(bytes);
    const markup = cleanTex(body);
    const headings = [...markup.matchAll(/\\(chapter|section|subsection|subsubsection)\*?(?:\[[^\]]+\])?\{((?:[^{}]|\{[^{}]*\})+)\}/g)]
      .map(([, kind, title]) => ({ title, level: ["chapter", "section", "subsection", "subsubsection"].indexOf(kind) + 1 }));
    const images = [];
    for (const [, reference] of markup.matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) {
      const asset = resolvePath(path, reference);
      const candidate = [asset, asset + ".ipe", asset + ".svg", asset + ".pdf",
        asset.replace(/-[\da-d]+$/, "") + ".ipe"].find(name => paths.has(name));
      images.push(imageReference(reference, candidate ?? asset));
    }
    const title = source.untitled?.[path] ?? headings[0]?.title;
    if (!title || !body.trim()) throw new Error("Incomplete LaTeX section: " + path);
    return { path, title, body, bytes, headings, images };
  });
}

export function readStructuredBook(source, tree, addAttachment, imageReference) {
  const read = source.format === "rst" ? rstBook : latexBook;
  if (!["rst", "latex"].includes(source.format)) throw new Error("Unsupported textbook format");
  return read(source, tree, addAttachment, imageReference);
}
