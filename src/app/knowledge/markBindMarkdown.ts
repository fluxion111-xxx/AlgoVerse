import type { ResourceDetail } from "./resources";
import { readerAnchor } from "./readerMarkdown";

type MarkBindContext = Pick<ResourceDetail, "id" | "chapter" | "chapters" | "chapter_parts" | "chapter_aliases">;

export function markBindPartId(path: string) {
  return readerAnchor(path, "part-");
}

export function markBindMarkdown(text: string, resource: MarkBindContext, chapterImages = resource.chapter.images): string {
  const base = new URL(resource.chapter.source_url);
  const root = new URL("./" + resource.chapter.path.split("/").slice(0, -1).map(() => "../").join(""), base);
  const chapters = new Map(resource.chapters.map(chapter => [chapter.path, chapter]));
  const inlined = new Set(resource.chapter_parts?.map(part => part.path));
  const templates = new Map(resource.chapter_parts?.filter(part => part.inline_template).map(part => [part.path, part]));
  const current = resource.chapter_aliases?.[resource.chapter.path] ?? resource.chapter.path;
  const clean = (value: string) => value
    .replace(/\{%\s*[^%\n]+\s*%\}/g, "")
    .replace(/(?:\\?\{){2}\s*(?:icon|bullet)(?:\\?_[a-zA-Z-]+)+[\s*]*(?:\|\s*safe\s*)?(?:(?:\\?\}){2})?/g, "")
    .replace(/⁇\s*(?:(?:icon|bullet)(?:\\?_[\w-]+)+\s*)?⁇/g, "")
    .replace(/\b(?:icon|bullet)(?:\\?_[a-zA-Z-]+)+\b[ \t]*/g, "")
    .replace(/\{\{\s*panel_state\s*\}\}|:fas-[a-z-]+:|:glyphicon-[a-z-]+:|%%/g, "");
  const escape = (value: string) => value.replace(/[&<"]/g, char => ({ "&": "&amp;", "<": "&lt;", '"': "&quot;" })[char]!);
  function include(reference: string, boilerplate: boolean, label?: string) {
    try {
      const rootPath = /^\{\{\s*baseUrl\s*\}\}\//.exec(reference)?.[0];
      const url = new URL(rootPath ? reference.slice(rootPath.length) : reference, rootPath ? root : base);
      if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return "";
      const path = decodeURIComponent(url.pathname.slice(root.pathname.length));
      const directory = path.slice(0, path.lastIndexOf("/") + 1);
      const candidate = boilerplate ? directory + (/^exercisesPanel\.md$/i.test(path.split("/").at(-1) ?? "") ? "exercises.md" : "text.md") : path;
      if (inlined.has(candidate) || candidate === current) return "";
      const target = chapters.get(candidate) ?? chapters.get(resource.chapter_aliases?.[candidate] ?? "");
      if (!target || target.path === resource.chapter.path) return "";
      return "\n\n[" + (label || target.title).replace(/[\[\]]/g, "") + "](<" + target.source_url + (boilerplate ? "" : url.hash) + ">)\n\n";
    } catch {
      return "";
    }
  }
  function panelReference(attrs: string) {
    const src = /\bsrc=["']([^"']+)["']/.exec(attrs)?.[1];
    const header = clean(/\bheader=["']([^"']+)["']/.exec(attrs)?.[1] ?? "").trim();
    return src ? include(src, /\bboilerplate\b/.test(attrs), header) : "";
  }
  function picture(reference: string) {
    const baseUrl = /^\{\{\s*baseUrl\s*\}\}\//;
    const path = reference.replace(baseUrl, "");
    if (resource.chapter.inline_template) {
      const target = URL.parse(path, baseUrl.test(reference) ? root : base);
      if (target?.protocol === "https:" && target.origin === root.origin && target.pathname.startsWith(root.pathname)) {
        const relative = target.pathname.slice(root.pathname.length);
        const described = chapterImages.some(image =>
          image.reference.replace(baseUrl, "") === path || image.path === relative || image.repositoryPath === relative);
        if (!described) return "\n\n[查看原图（站外）](<" + target.href + ">)\n\n";
      }
    }
    return "\n\n![](<" + path + ">)\n\n";
  }
  const originalMacros = [...resource.chapter.body.matchAll(/\{%\s*macro print_sensitive_panels\([^\n]*%\}([\s\S]*?)\{%\s*endmacro\s*%\}/g)];
  const junitGuide = /^\s*\{%\s*set junit_ug = "(https:\/\/junit\.org\/junit5\/docs\/[\w.-]+\/user-guide\/)"\s*%\}\s*$/m
    .exec(resource.chapter.body)?.[1];
  let recoveredMacro = 0;
  let fence: string | undefined;
  let frontmatter = false;
  return text.split("\n").map(line => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      return line;
    }
    if (fence) return line;
    if (resource.id === "se-edu-software-engineering" &&
      /^\s*\{%\s*macro\s+(?:button_green|button_light|dropdown)\(text\)\s*%\}<span[^\n]*<\/span>\{%\s*endmacro\s*%\}\s*$/.test(line)) return "";
    const gitTabs = /^\s*(?:>\s*)?\{\{\s*show_git_tabs\(\s*(?:["'](_\d+[a-z]?)["'])?\s*\)\s*\}\}\s*$/.exec(line);
    if (gitTabs) {
      if (resource.chapter.inline_template) return "";
      const folder = resource.chapter.path.slice(0, resource.chapter.path.lastIndexOf("/") + 1);
      const tabs = ["sourcetree", "cli"].flatMap(tool => {
        const part = templates.get(folder + tool + (gitTabs[1] ?? "") + ".md");
        return part ? ['<div data-reader-block="tab" data-reader-title="' +
          (tool === "cli" ? "命令行" : "Sourcetree") + '">\n\n' +
          markBindMarkdown(part.body, { ...resource, chapter: part }, chapterImages) + "\n\n</div>"] : [];
      });
      return tabs.length ? '\n\n<div data-reader-block="tabs">\n\n' + tabs.join("\n\n") + "\n\n</div>\n\n" : "";
    }
    if (/^\s*\{\{\s*print_sensitive_panels\(/.test(line) ||
      /common\/\s*macros\.njk.*(?:导入|import).*show\\?_git\\?_tabs/.test(line)) return "";
    if (/^\s*⁇\s*宏print\\?_sensitive\\?_panels/.test(line)) {
      const original = originalMacros[recoveredMacro++]?.[1] ?? "";
      return Array.from(original.matchAll(/<panel\b([^>]+)>/g), match => panelReference(match[1])).join("");
    }
    if (/^\s*<frontmatter\b/i.test(line)) frontmatter = true;
    if (frontmatter) {
      if (/<\/frontmatter>/i.test(line)) frontmatter = false;
      return "";
    }
    if (/^\s*<\/?(?:div|box)\b[^>]*>\s*$|^\s*<span id="title"/.test(line)) return "";
    return line.replace(/<include\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*?)>(?:\s*<\/include>)?/gi,
      (_tag, before: string, reference: string, after: string) => include(reference, /\bboilerplate\b/i.test(before + after)))
      .replace(/<span\s+id=["'](?:prereqs|outcomes)["']\s*>(.*?)<\/span>/gi, (tag, value: string) => {
        const content = clean(value).trim();
        const description = /icon\\?_(?:outcome|prereq)\b/i.test(value) ? content.replace(/^(?:⁇[ \t]*)+/, "") : content;
        if (!description) return "";
        const isOutcome = tag.includes("outcomes");
        return '\n\n**<span data-reader-symbol="' + (isOutcome ? "goal" : "prerequisite") + '">' +
          (isOutcome ? "学习目标" : "先修要求") + "</span>** · " + description + "\n\n";
      })
      .replace(/<tooltip\b[^>]*\bcontent=(["'])(.*?)\1[^>]*>(.*?)<\/tooltip>/gi,
        (_tag, _quote: string, title: string, label: string) => '<span title="' + escape(title) + '">' + label + "</span>")
      .replace(/<pic\b[^>]*\bsrc=["']([^"']+)["'][^>]*>(?:\s*<\/pic>)?/gi, (_tag, reference: string) => picture(reference))
      .replace(/<panel\b([^>]*)>/gi, (_tag, attrs: string) => {
        if (/\bsrc=["']/.test(attrs)) return panelReference(attrs);
        const heading = clean(/\bheader=["']([^"']+)["']/.exec(attrs)?.[1] ?? "").trim();
        const label = heading === "Answer" ? "答案" : heading === "Hint" ? "提示" : heading === "Solution" ? "解答" : heading || "展开内容";
        return "\n\n<details><summary>" + escape(label) + "</summary>\n\n";
      })
      .replace(/<\/panel>/gi, "\n\n</details>\n\n")
      .replace(/<tabs\b[^>]*>/gi, '\n\n<div data-reader-block="tabs">\n\n')
      .replace(/<tab\b([^>]*)>/gi, (_tag, attrs: string) => {
        const header = /\bheader=["']([^"']+)["']/.exec(attrs)?.[1] ?? "";
        const label = clean(header).trim() || (/icon_video/i.test(header) ? "视频" : "正文");
        return '\n\n<div data-reader-block="tab" data-reader-title="' + escape(label) + '">\n\n';
      })
      .replace(/<\/tabs?>/gi, "\n\n</div>\n\n")
      .replace(/@?\[(?:youtube(?:\s+键盘)?|视频)\]\(([\w-]{11})\)/gi, (_match, id: string) => "[观看配套视频](https://www.youtube.com/watch?v=" + id + ")")
      .replace(/\[\s*(?:\{\{\s*icon_print\s*\}\}|⁇\s*icon\\?_print\s*⁇)\s*\]\([^\r\n)]*\)/g, "")
      .split(/(`+[^`]*`+)/g).map((chunk, index) => {
        if (index % 2) return chunk;
        const display = clean(chunk);
        if (resource.id !== "se-edu-software-engineering") return display;
        return display
          .replace(/\{\{\s*(good|bad)\s*\}\}/g, (_match, kind: string) => kind === "good" ? "良好示例" : "反例")
          .replace(/\{\{\s*different\s*\}\}/g, "与 C++ 的差异")
          .replace(/\{\{\s*junit_ug\s*\}\}/g, raw => junitGuide ?? raw)
          .replace(/\{\{\s*(?:button_green|button_light|dropdown)\(\s*(["'])(.*?)\1\s*\)\s*\}\}/g,
            (_match, _quote: string, label: string) => "<strong>" + escape(label).replace(/:/g, "&#58;") + "</strong>")
          .replace(/(!?\[[^\]\n]*\]\(<?)\{\{\s*baseUrl\s*\}\}\//g,
          (_match, start: string) => start + (start.startsWith("!") ? "" : root.href))
          .replace(/\{\{\s*java_tutorial\s*\}\}/g, "https://docs.oracle.com/javase/tutorial")
          .replace(/\{\{\s*java_api\s*\}\}/g, "https://docs.oracle.com/javase/9/docs/api")
          .replace(/\{\{\s*java_version\s*\}\}/g, "9")
          .replace(/\{\{\s*oracle\s*\}\}/g, "Java Tutorial")
          .replace(/\{\{\s*similar\s*\}\}/g, resource.chapter.path.startsWith("cppToJava/") ? "与 C++ 类似。" : "写法类似。");
      }).join("");
  }).join("\n");
}
