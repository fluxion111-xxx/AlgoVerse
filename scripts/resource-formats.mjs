import { execFileSync } from "node:child_process";
import { posix } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const remote = /^https?:\/\//i;
const frontmatter = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

function walk(node, visit) {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

function plainText(node) {
  if (typeof node.value === "string") return node.value;
  return (node.children ?? []).map(plainText).join("");
}

export function markdownDetails(body) {
  const headings = [];
  const imageNodes = [];
  const definitions = new Map();
  walk(fromMarkdown(body), node => {
    if (node.type === "heading") headings.push({ level: node.depth, title: plainText(node) });
    if (node.type === "image" || node.type === "imageReference") imageNodes.push(node);
    if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  const images = imageNodes.map(node => ({
    url: node.type === "image" ? node.url : definitions.get(node.identifier), alt: node.alt,
  }));
  return { headings, images };
}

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

function latexChapter(source, tree, imageReference, path, sourceTitle) {
  const bytes = tree.read(path);
  const body = utf8.decode(bytes);
  const markup = cleanTex(body);
  const headings = [...markup.matchAll(/\\(chapter|section|subsection|subsubsection)\*?(?:\[[^\]]+\])?\{((?:[^{}]|\{[^{}]*\})+)\}/g)]
    .map(([, kind, title]) => ({ title, level: ["chapter", "section", "subsection", "subsubsection"].indexOf(kind) + 1 }));
  const images = [];
  for (const [, reference] of markup.matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) {
    const asset = resolvePath(path, reference);
    const candidate = [asset, asset + ".ipe", asset + ".svg", asset + ".pdf",
      asset.replace(/-[\da-d]+$/, "") + ".ipe"].find(name => tree.has(name));
    images.push(imageReference(reference, candidate ?? asset, path));
  }
  const title = sourceTitle ?? source.untitled?.[path] ?? headings[0]?.title;
  if (!title || !body.trim()) throw new Error("Incomplete LaTeX section: " + path);
  return { path, title, body, bytes, headings, images };
}

function latexBook(source, tree, addAttachment, imageReference) {
  if (source.sections) {
    const chapters = source.sections.map(({ path, title }) => latexChapter(source, tree, imageReference, path, title));
    for (const path of source.supportFiles) addAttachment(path, "companion");
    return chapters;
  }
  const root = posix.dirname(source.contents);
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

  return [source.contents, ...sections].map(path => latexChapter(source, tree, imageReference, path));
}

function bookdown(source, tree, addAttachment, imageReference) {
  const paths = tree.paths.filter(path => !path.includes("/") && path.endsWith(".Rmd"));
  const sections = [source.contents, ...paths.filter(path => path !== source.contents).sort()];
  return sections.map(path => {
    const bytes = tree.read(path);
    const body = utf8.decode(bytes);
    const { headings, images: markdownImages } = markdownDetails(body);
    const figurePaths = [...body.matchAll(/knitr::include_graphics\(\s*["']([^"']+)["']\s*\)/g)].map(match => match[1]);
    if (figurePaths.length !== [...body.matchAll(/knitr::include_graphics\(/g)].length) {
      throw new Error("Review unresolved Bookdown figure references in " + path);
    }
    const images = [...markdownImages.map(image => image.url), ...figurePaths].map(reference =>
      imageReference(reference, remote.test(reference) ? reference : resolvePath(path, reference)));
    for (const [, reference] of body.matchAll(/\bread_csv\(\s*["']([^"']+\.csv)["']/gi)) {
      const table = resolvePath(path, reference);
      if (!source.tableDirectory || !table.startsWith(source.tableDirectory)) {
        throw new Error("Review Bookdown table source: " + table);
      }
      addAttachment(table, "companion");
    }
    const title = source.untitled?.[path] ?? headings[0]?.title;
    if (!title || !body.trim()) throw new Error("Incomplete Bookdown section: " + path);
    return { path, title, body, bytes, headings, images };
  });
}

function sourceImages(markup, format, markdownImages) {
  const references = markdownImages.map(({ url }) => url);
  walk(fromMarkdown(markup), node => {
    if (node.type === "html" || (node.type === "code" && node.lang === "{raw}" && node.meta === "html")) {
      const imageTags = format === "markbind" ? /<(?:img|pic)\b[^>]*?\s+src\s*=\s*["']([^"']+)["']/gi :
        /<img\b[^>]*?\s+src\s*=\s*["']([^"']+)["']/gi;
      for (const [, reference] of node.value.matchAll(imageTags)) {
        references.push(reference);
      }
    }
    if (node.type === "code") {
      if (["{figure}", "{image}"].includes(node.lang) && node.meta) references.push(node.meta);
      if (format === "jupyterbook" && /^\{(?:admonition|note|tip|warning|hint|dropdown)\}$/.test(node.lang)) {
        references.push(...sourceImages(node.value, format, markdownDetails(node.value).images));
      }
      if (node.lang === "eval_rst") {
        for (const [, reference] of node.value.matchAll(/^\s*\.\. (?:figure|image)::\s+(\S+)/gm)) {
          references.push(reference);
        }
      }
    }
  });
  if (format === "jupyterbook") {
    for (const [, reference] of markup.matchAll(/^background-image: url\(["']?([^()"']+)["']?\)/gm)) {
      references.push(reference);
    }
  }
  if (format === "markdeep") {
    for (const [, reference] of markup.matchAll(/!\[(?:[^[\]]|\[[^[\]]*\])*\]\(\s*(\.\.\/images\/[\w./-]+)(?:[ \t]+[^()\r\n]*)?\)/g)) {
      references.push(reference);
    }
  }
  return [...new Set(references)];
}

function fullStackSections(source, tree, visit, read) {
  const names = read(source.contents).match(/^  zh: \{\r?\n([\s\S]+?)^  \},/m)?.[1];
  if (!names) throw new Error("Missing Chinese course navigation");
  for (const [, part, entries] of names.matchAll(/^    (\d+): \{\r?\n([\s\S]*?)^    \},/gm)) {
    const prefix = "src/content/" + part + "/zh/part" + part;
    visit(prefix + ".md", "第 " + part + " 部分");
    const sections = [...entries.matchAll(/^      ([a-z]): '([^'\r\n]+)',/gm)]
      .map(([, letter, title]) => [prefix + letter + ".md", title]);
    const archive = Object.entries(source.archivedSections ?? {}).filter(([path]) => path.startsWith(prefix));
    const files = tree.paths.filter(path => path.startsWith(prefix) && path.endsWith(".md"));
    if (files.length !== sections.length + archive.length + 1) throw new Error("Unexpected Full Stack Open section count in part " + part);
    for (const [path, title] of [...sections, ...archive]) visit(path, title);
  }
}

function linuxJourneySections(source, tree, visit, read, addAttachment) {
  const courses = tree.paths.filter(path => /^courses\/[a-z-]+\.yml$/.test(path)).map(path => {
    const config = read(path);
    const id = /^id: ([a-z-]+)\r?$/m.exec(config)?.[1];
    const category = /^category:\r?\n  id: ([a-z-]+)\r?$/m.exec(config)?.[1];
    const position = /^order_index: (\d+)\r?$/m.exec(config)?.[1];
    if (!id || !category || position === undefined) throw new Error("Invalid Linux Journey course metadata: " + path);
    return { path, id, category, position: Number(position) };
  });
  for (const category of source.categories) {
    const ordered = courses.filter(course => course.category === category).sort((a, b) => a.position - b.position);
    if (!ordered.length) throw new Error("Unknown Linux Journey category: " + category);
    for (const course of ordered) {
      const prefix = "lessons/zh/" + course.id + "/";
      const reference = "lessons/en/" + course.id + "/";
      const sections = tree.paths.filter(path => path.startsWith(prefix) && path.endsWith(".md")).map(path => {
        const fields = frontmatter.exec(read(path))?.[1] ?? "";
        const title = /^title: "(.+)"\r?$/m.exec(fields)?.[1];
        const position = /^order_index: (\d+)\r?$/m.exec(fields)?.[1];
        if (!title || position === undefined || !tree.has(reference + posix.basename(path))) {
          throw new Error("Incomplete Chinese Linux Journey lesson: " + path);
        }
        return { path, title, position: Number(position) };
      }).sort((a, b) => a.position - b.position);
      if (sections.length !== tree.paths.filter(path => path.startsWith(reference) && path.endsWith(".md")).length) {
        throw new Error("Chinese Linux Journey coverage differs from English in " + course.id);
      }
      addAttachment(course.path, "companion");
      for (const { path, title } of sections) visit(path, title);
    }
  }
}

function markBindSections(source, tree, visit, read) {
  const contents = read(source.contents);
  visit(source.contents, source.title);
  const references = [...contents.matchAll(/^\* \[([^\]]+)\]\(\{\{baseUrl\}\}\/(\w+)\/\)/gm)];
  if (!references.length) throw new Error("Empty MarkBind textbook table of contents");
  for (const path of source.introSections) visit(path);
  for (const [, title, directory] of references) {
    visit(directory + "/text.md", title);
    for (const path of tree.paths.filter(path => path.startsWith(directory + "/") && /\/(?:text|exercises)\.md$/.test(path))) {
      visit(path);
    }
  }
  for (const path of source.extraSections) visit(path);
}

function sourceBook(source, tree, addAttachment, imageReference) {
  const { format } = source;
  const chapters = [];
  const visited = new Set();
  const missingSections = new Set();
  const root = posix.dirname(source.contents);
  const read = path => utf8.decode(tree.read(path));
  const jupyterPath = path => path.replace(/^jupyter-book\/(python_scripts|figures)\//, "$1/");

  function visit(path, sourceTitle) {
    if (visited.has(path)) return;
    visited.add(path);
    const bytes = tree.read(path);
    const body = utf8.decode(bytes);
    if (format === "markbind" && !body.trim()) return;
    const markup = path.endsWith(".py") ? [...body.matchAll(/^# %% \[markdown\][^\r\n]*\r?\n([\s\S]*?)(?=^# %%|(?![\s\S]))/gm)]
      .map(([, cell]) => cell.replace(/^# ?/gm, "")).join("\n\n") :
      body.replace(frontmatter, "");
    const { headings, images: markdownImages } = markdownDetails(markup);
    const markBindTitle = format === "markbind" ?
      /<span id="title">([^<]+)<\/span>/.exec(body)?.[1] ??
      /<frontmatter>\s*title: "([^"]+)"/.exec(body)?.[1] : undefined;
    const sectionName = format === "markbind" ? path.replace(/\/(?:text|exercises)\.md$/, "").replaceAll("/", " / ") : undefined;
    const title = source.untitled?.[path] ?? sourceTitle ?? markBindTitle ?? headings[0]?.title ?? sectionName;
    if (!title || !body.trim()) throw new Error("Incomplete textbook section: " + path);
    const references = [...sourceImages(markup, format, markdownImages), ...Object.keys(source.chapterImageAliases?.[path] ?? {})];
    if (format === "fullstackopen") {
      const cover = /^mainImage: (\S+)/m.exec(frontmatter.exec(body)?.[1] ?? "")?.[1];
      if (cover) references.push(cover);
    }
    const images = [...new Set(references)].map(reference => {
      let url = reference.replace(/^\{\{\s*site\.baseurl\s*\}\}/, "");
      if (format === "linuxjourney") {
        url = url.replace(/^https:\/\/cdn\.jsdelivr\.net\/gh\/labex-labs\/linuxjourney@master\//, "/");
      }
      if (format === "markbind") url = url.replace(/^\{\{baseUrl\}\}/, "").replaceAll("\\", "/");
      if (remote.test(url)) return imageReference(reference, url, path);
      const local = resolvePath(path, source.chapterImageAliases?.[path]?.[reference] ?? decodeURIComponent(url), ["markbind", "linuxjourney"].includes(format) ? "" : root);
      return imageReference(reference, format === "jupyterbook" ? jupyterPath(local) : local, path);
    });
    chapters.push({ path, title, body, bytes, headings, images });
    if (format === "d2lbook") {
      for (const [, block] of body.matchAll(/^```toc[ \t]*\r?\n([\s\S]*?)^```\s*$/gm)) {
        for (const line of block.split(/\r?\n/)) {
          const entry = line.trim();
          if (!entry || entry.startsWith(":")) continue;
          visit(resolvePath(path, entry + ".md"));
        }
      }
    } else if (format === "jupyterbook") {
      for (const [, deck] of body.matchAll(/src="\.\.\/slides\/index\.html\?file=\.\.\/(slides\/[\w-]+\.md)"/g)) {
        visit(deck);
      }
    } else if (format === "markbind") {
      for (const [, reference, close] of body.matchAll(/<include\b[^>]*\bsrc=["']([^"'#]+\.md)(?:#[^"']*)?["']([^>]*)>/g)) {
        if (remote.test(reference)) continue;
        const location = reference.replace(/^\{\{baseUrl\}\}/, "").replaceAll("\\", "/");
        const target = resolvePath(path, location);
        if (/\bboilerplate\b/.test(close)) {
          const text = posix.join(posix.dirname(target), "text.md");
          if (tree.has(text)) visit(text);
        } else if (tree.has(target)) {
          visit(target);
        } else if (!source.unavailableIncludes?.includes(target)) {
          missingSections.add(target);
        }
      }
    }
  }

  if (format === "jekyll") {
    visit(source.contents);
    const directories = tree.paths.filter(path => /^[\w-]+\/index\.md$/.test(path));
    const navOrder = paths => paths.map(path => {
      const order = /^nav_order:\s*(\d+)\s*$/m.exec(read(path));
      if (!order) throw new Error("Missing Jekyll navigation position: " + path);
      return { path, order: Number(order[1]) };
    }).sort((a, b) => a.order - b.order).map(({ path }) => path);
    for (const index of navOrder(directories)) {
      visit(index);
      const directory = posix.dirname(index);
      const sections = tree.paths.filter(path => path !== index && posix.dirname(path) === directory && path.endsWith(".md"));
      for (const path of navOrder(sections)) visit(path);
    }
  } else if (format === "jupyterbook") {
    const contents = read(source.contents);
    const start = /^root: ([\w-]+)\r?$/m.exec(contents)?.[1];
    const entries = [...contents.matchAll(/^[ \t]*- file: ([\w./-]+)[ \t]*\r?$/gm)].map(([, name]) => name);
    if (!start || entries.length !== [...contents.matchAll(/^[ \t]*- file:/gm)].length || !entries.length) {
      throw new Error("Unsupported Jupyter Book table of contents");
    }
    for (const entry of [start, ...entries]) {
      const path = jupyterPath(posix.join(root, source.contentsAliases?.[entry] ?? entry));
      const candidates = [path, path + ".md", path + ".py"].filter(candidate => tree.has(candidate));
      if (candidates.length !== 1) throw new Error("Unresolved Jupyter Book entry: " + entry);
      visit(candidates[0]);
    }
    addAttachment(source.contents, "companion");
  } else if (format === "fullstackopen") {
    fullStackSections(source, tree, visit, read);
  } else if (format === "linuxjourney") {
    linuxJourneySections(source, tree, visit, read, addAttachment);
  } else if (format === "markbind") {
    markBindSections(source, tree, visit, read);
  } else if (format === "markdown" && source.contentsLinks) {
    walk(fromMarkdown(read(source.contents)), node => {
      if (node.type !== "link" || remote.test(node.url) || !node.url.endsWith(".md")) return;
      visit(resolvePath(source.contents, decodeURIComponent(node.url), root), plainText(node));
    });
    addAttachment(source.contents, "companion");
  } else if (source.sections) {
    for (const { path, title } of source.sections) visit(path, title);
  } else {
    visit(source.contents);
  }
  if (missingSections.size) throw new Error("Unresolved MarkBind includes: " + [...missingSections].join(", "));
  if (chapters.length !== source.expectedSections) throw new Error("Unexpected textbook section count: " + chapters.length);
  return chapters;
}

const extractPdf = [
  "import io, logging, sys",
  "from pypdf import PdfReader, __version__",
  "logging.getLogger('pypdf').setLevel(logging.ERROR)",
  "if __version__ != '6.21.4': raise SystemExit('PDF indexing requires pypdf 6.21.4')",
  "book = PdfReader(io.BytesIO(sys.stdin.buffer.read()), strict=True)",
  "if book.is_encrypted: raise SystemExit('Encrypted PDF')",
  "start, end = map(int, sys.argv[1:3])",
  "end = end or len(book.pages)",
  "if not 1 <= start <= end <= len(book.pages): raise SystemExit('Invalid PDF page range')",
  "pages = [page.extract_text() or '' for page in book.pages[start - 1:end]]",
  "sys.stdout.buffer.write('\\n\\n'.join(pages).replace('\\0', '').encode('utf-8'))",
].join("\n");

export function pdfText(bytes, from = 1, to = 0) {
  return utf8.decode(execFileSync(process.env.ALGOVERSE_RESOURCE_PDF_PYTHON ?? "python",
    ["-I", "-c", extractPdf, String(from), String(to)], {
      input: bytes, windowsHide: true, timeout: 30000, maxBuffer: 8 * 1024 * 1024,
    }));
}

function pdfBook(source, tree, addAttachment) {
  return source.pdfSections.map(({ path, title, from, to }) => {
    const { bytes: original } = addAttachment(path, "companion");
    const body = pdfText(original, from, to);
    if (!body.trim()) throw new Error("PDF has no searchable text: " + path);
    return { path, title, body, bytes: Buffer.from(body), headings: [{ level: 1, title }], images: [] };
  });
}

function notebookBook(source, tree, addAttachment, imageReference) {
  return source.sections.map(({ path, title }) => {
    const notebook = JSON.parse(utf8.decode(tree.read(path)));
    if (notebook.nbformat !== 4 || !Array.isArray(notebook.cells)) throw new Error("Invalid notebook: " + path);
    const language = notebook.metadata?.kernelspec?.language ?? notebook.metadata?.language_info?.name ?? "text";
    const cells = notebook.cells.map(cell => {
      if (!["markdown", "code", "raw"].includes(cell.cell_type)) throw new Error("Unsupported notebook cell: " + path);
      const body = Array.isArray(cell.source) ? cell.source.join("") : cell.source;
      if (typeof body !== "string" || body.includes("\0")) throw new Error("Invalid notebook cell source: " + path);
      return { type: cell.cell_type, body };
    });
    const prose = cells.filter(cell => cell.type === "markdown").map(cell => cell.body).join("\n\n");
    if (!prose.trim() || !cells.some(cell => cell.type === "code" && cell.body.trim())) throw new Error("Notebook has no lesson: " + path);
    const { headings, images: markdownImages } = markdownDetails(prose);
    const references = new Set(sourceImages(prose, "markdown", markdownImages));
    const images = [...references].map(reference => {
      if (remote.test(reference)) return imageReference(reference, reference, path);
      const decoded = decodeURIComponent(reference);
      const local = resolvePath(path, decoded);
      const movedImage = source.notebookImageRoot && decoded.startsWith(source.notebookImageRoot) && tree.has(decoded);
      return imageReference(reference, !tree.has(local) && movedImage ? decoded : local, path);
    });
    const body = cells.map(cell => cell.body).join("\n\n");
    return { path, title, body, bytes: Buffer.from(body), headings, images, structure: { language, cells } };
  });
}

function codeBook(source, tree) {
  return source.sections.map(({ path, title }) => {
    const bytes = tree.read(path);
    const body = utf8.decode(bytes);
    if (!body.trim()) throw new Error("Empty source sample: " + path);
    if (source.format === "json") JSON.parse(body);
    return { path, title, body, bytes, headings: [], images: [] };
  });
}

export function readStructuredBook(source, tree, addAttachment, imageReference) {
  const adapters = { rst: rstBook, latex: latexBook, bookdown, pdf: pdfBook,
    jekyll: sourceBook, d2lbook: sourceBook, jupyterbook: sourceBook,
    fullstackopen: sourceBook, linuxjourney: sourceBook, markbind: sourceBook,
    markdown: sourceBook, markdeep: sourceBook, html: sourceBook, ipynb: notebookBook, code: codeBook, json: codeBook };
  if (!Object.hasOwn(adapters, source.format)) throw new Error("Unsupported textbook format");
  const read = adapters[source.format];
  return read(source, tree, addAttachment, imageReference);
}
