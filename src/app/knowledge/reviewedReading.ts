import type { Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import type { ReviewedParagraph } from "./resources";

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

function text(node: PhrasingContent): string {
  if ("value" in node) return node.value;
  return "children" in node ? node.children.map(text).join("") : "";
}

function resources(nodes: PhrasingContent[]): string[] {
  return nodes.flatMap(node => {
    if (node.type === "inlineCode" || node.type === "inlineMath") return [node.type + ":" + node.value.replace(/\n[ \t]+/g, "\n")];
    if (node.type === "link") return ["link:" + node.url, ...resources(node.children)];
    if (node.type === "image") return ["image:" + node.url];
    if ("identifier" in node) return [node.type + ":" + node.identifier];
    return "children" in node ? resources(node.children) : [];
  });
}

function preservesResources(source: PhrasingContent[], translation: PhrasingContent[]) {
  const preserved = new Set(resources(translation));
  return resources(source).every(item => preserved.has(item));
}

function language(paragraph: Paragraph, lang: string): Paragraph {
  return { ...paragraph, data: { ...paragraph.data, hProperties: { ...paragraph.data?.hProperties, lang } } };
}

export function remarkReviewedReading({ pairs, compare }: { pairs: ReviewedParagraph[]; compare: boolean }) {
  return (root: Root, file: { value: unknown }) => {
    const markdown = String(file.value);
    const excerpt = (node: RootContent, value = markdown) => node.position?.start.offset === undefined || node.position.end.offset === undefined
      ? "" : value.slice(node.position.start.offset, node.position.end.offset).trim();
    const key = (value: string) => value.replace(/\n[ \t]+/g, "\n");
    const definitions = root.children.filter(node => node.type === "definition" || node.type === "footnoteDefinition")
      .map(node => excerpt(node)).join("\n\n");
    const groups = new Map<string, ReviewedParagraph[]>();
    function register(pair: ReviewedParagraph) {
      const original = key(pair.original);
      const list = groups.get(original) ?? [];
      list.push(pair);
      groups.set(original, list);
    }
    for (const pair of pairs) {
      const sourceList = parser.parse(pair.original).children;
      const translatedList = parser.parse(pair.chinese).children;
      const [from] = sourceList;
      const [to] = translatedList;
      if (sourceList.length === 1 && translatedList.length === 1 && from?.type === "list" && to?.type === "list" &&
        from.ordered === to.ordered && from.start === to.start && from.children.length > 1 && from.children.length === to.children.length &&
        [...from.children, ...to.children].every(item => item.checked == null && item.children.length === 1 && item.children[0].type === "paragraph")) {
        from.children.forEach((item, i) => register({ ...pair,
          original: excerpt(item.children[0], pair.original), chinese: excerpt(to.children[i].children[0], pair.chinese),
        }));
        continue;
      }
      // The Markdown parser leaves the list marker outside the paragraph's source range.
      const marker = /^(?:\d+[.)]|[-+*])[ \t]+/;
      const listItem = marker.test(pair.original) && marker.test(pair.chinese);
      const original = listItem ? pair.original.replace(marker, "") : pair.original;
      const chinese = listItem ? pair.chinese.replace(marker, "") : pair.chinese;
      const sourceBlocks = parser.parse(original).children;
      const translatedBlocks = parser.parse(chinese).children;
      // A published paragraph can contain a displayed equation or imported code.
      // Match its prose only if the intervening blocks are identical.
      const proseBlock = (node: RootContent) => node.type === "paragraph" && node.children.some(child =>
        child.type !== "html" && text(child).trim());
      if (sourceBlocks.some(node => node.type === "math" || node.type === "code") && sourceBlocks.length === translatedBlocks.length &&
        sourceBlocks.every((node, i) => node.type === translatedBlocks[i].type &&
          (proseBlock(node) || excerpt(node, original) === excerpt(translatedBlocks[i], chinese)))) {
        sourceBlocks.forEach((node, i) => {
          if (proseBlock(node)) register({ ...pair,
            original: excerpt(node, original), chinese: excerpt(translatedBlocks[i], chinese) });
        });
      } else register({ ...pair, original, chinese });
    }
    function candidates(children: RootContent[]): RootContent[] {
      return children.flatMap(node => {
        if (node.type === "paragraph" || node.type === "heading") return [node];
        return node.type === "list" || node.type === "listItem" || node.type === "blockquote" || node.type === "footnoteDefinition" ? candidates(node.children) : [];
      });
    }
    const counts = new Map<string, number>();
    for (const node of candidates(root.children)) {
      const value = key(excerpt(node));
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const seen = new Map<string, number>();

    function translate(node: RootContent): RootContent {
      if (node.type === "list" || node.type === "listItem" || node.type === "blockquote" || node.type === "footnoteDefinition") {
        node.children.forEach((child, i) => { node.children[i] = translate(child) as typeof child; });
        return node;
      }
      if (node.type !== "paragraph" && node.type !== "heading") return node;
      const source = key(excerpt(node));
      const occurrence = seen.get(source) ?? 0;
      seen.set(source, occurrence + 1);
      const translation = groups.get(source)?.find(pair => pair.occurrence === occurrence && pair.total === counts.get(source));
      const parsed = translation && parser.parse(translation.chinese + "\n\n" + definitions).children[0];
      if (node.type === "heading") {
        if (parsed?.type !== "heading" || parsed.depth !== node.depth || !preservesResources(node.children, parsed.children)) return node;
        const heading = node.children.map(text).join("");
        const explicit = /\s*\{#([^\s}]+)(?:\s+[^}]+)?\}\s*$/.exec(heading);
        return { ...node, children: parsed.children, data: { ...node.data, hProperties: {
          ...(explicit && { id: explicit[1] }), dataReaderSourceTitle: heading.slice(0, explicit?.index ?? heading.length).trim(),
        } } };
      }
      // Source-only blocks such as a figure, formula or a code attachment stay in the normal pipeline.
      const prose = node.children.filter(child => child.type === "text" || child.type === "emphasis" || child.type === "strong")
        .map(text).join(" ");
      const chinese = parsed?.type === "paragraph" && preservesResources(node.children, parsed.children)
        ? language(parsed, "zh-CN") : undefined;
      if (!chinese && (prose.match(/\b[A-Za-z]{2,}\b/g)?.length ?? 0) < 3) return node;
      if (chinese && !compare) return chinese;
      const pending: Paragraph = { type: "paragraph", children: [{ type: "text", value: "本段待校译" }] };
      return { type: "blockquote", data: { hName: "div", hProperties: {
        dataReaderBlock: chinese ? "bilingual-paragraph" : "untranslated-paragraph",
      } }, children: [language(node, "en"), chinese ?? language(pending, "zh-CN")] };
    }
    root.children = root.children.map(translate);
  };
}
