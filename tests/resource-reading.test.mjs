import assert from "node:assert/strict";
import { test } from "node:test";
import { unified } from "unified";
import GithubSlugger from "github-slugger";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeKatex from "rehype-katex";
import { chapterContributors, normalizeReaderMarkdown, odsMathMacros, readerFragment, readerSchema, readerText, rehypeReaderAnchors, rehypeWithoutYouTube, remarkReaderContent }
  from "../src/app/knowledge/readerMarkdown.ts";
import { applyReadingEdition, bilingualReading, correctChineseTerms, readingEdition } from "../src/lib/readingEdition.ts";
import { remarkReviewedReading } from "../src/app/knowledge/reviewedReading.ts";
import { jupyterBookSectionLinks, markBindResourcePaths, textbookHeadingTitle, textbookStructure } from "../src/lib/textbookStructure.mjs";
import editorial from "../integration/resources/reading-edits.json" with { type: "json" };
import fallbacks from "../integration/resources/teaching-fallbacks.json" with { type: "json" };

function ast(input, format, { hideYouTube = false, language, outerTitle, macros, reviewed, bookdownTables } = {}) {
  const pipeline = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
  if (reviewed) pipeline.use(remarkReviewedReading, reviewed);
  pipeline.use(remarkReaderContent).use(remarkRehype, { allowDangerousHtml: true }).use(rehypeRaw);
  if (hideYouTube) pipeline.use(rehypeWithoutYouTube);
  pipeline.use(rehypeSanitize, readerSchema).use(rehypeReaderAnchors, { prefix: "lesson-", outerTitle }).use(rehypeKatex, { trust: false, macros });
  const normalized = normalizeReaderMarkdown(input, undefined, [], format, language, undefined, undefined, bookdownTables);
  return pipeline.runSync(pipeline.parse(normalized), normalized);
}

function nodes(root, filter) {
  return (root.children ?? []).flatMap(child => [ ...(child.type === "element" && filter(child) ? [child] : []), ...nodes(child, filter) ]);
}

test("shared reader renders database identifiers and publisher math without touching literal code", () => {
  const literal = String.raw`\texttt{a^2[i][j]}`;
  const markdown = [
    String.raw`$\sigma_{\text{author_id}=6}(A)$ and $\text{base_addr}$`,
    String.raw`$$\begin{eqnarray*}x &=& 1\\y &=& 2\end{eqnarray*}$$`,
    ["$$", String.raw`\begin{array}{@{}l@{}} \mbox{at most $O(1)$} \\ \texttt{a^2[i][j]} \end{array}`, "$$"].join("\n"),
    ["$$", String.raw`\begin{cases}0 & \mbox{if $L_{\texttt{r}}$ is empty}\\1 & \mbox{otherwise}\end{cases}`, "$$"].join("\n"),
    ["```latex", literal, "```"].join("\n"),
  ].join("\n\n");
  const root = ast(markdown);
  assert.deepEqual(nodes(root, node => node.properties.className?.includes("katex-error")).map(node => node.properties.title), []);
  assert.equal(nodes(root, node => node.properties.className?.includes("katex")).length, 5);
  assert.ok(nodes(root, node => node.tagName === "mtext" && readerText(node) === "author_id").length);
  assert.ok(nodes(root, node => node.tagName === "code" && readerText(node).trim() === literal).length);
});

test("Bookdown restores static images, CSV tables, captions and protected register text", () => {
  const input = [
    String.raw`查看图\@ref(fig:frame)和表\@ref(tab:registers)。相对于$sp的偏移，也就不需要帧指针\$fp。`,
    "", "```{r frame, echo=FALSE, fig.cap='原书栈帧图', out.width='50%'}",
    "knitr::include_graphics('./images/frame.png')", "```", "",
    "```{r registers, echo=FALSE, tab.cap='原书寄存器表'}",
    'readr::read_csv("./materials/reg.csv") %>%', 'add_header_row(values=c("寄存器","用途"), colwidths=c(1,1)) %>%',
    'delete_part(part="header") %>%', 'footnote(j=1, value=as_paragraph(c("保留原表注释")),part="header")', "```",
  ].join("\n");
  const root = ast(input, "bookdown", { bookdownTables: { "materials/reg.csv": 'a,b\r\n"$sp","栈顶, 指针"\r\n"$fp","<unsafe>\n原始文本"\r\n' } });
  assert.deepEqual(nodes(root, node => node.tagName === "img").map(node => [node.properties.src, node.properties.alt]),
    [["./images/frame.png", "原书栈帧图"]]);
  assert.deepEqual(nodes(root, node => node.tagName === "caption").map(readerText), ["原书寄存器表"]);
  assert.deepEqual(nodes(root, node => node.tagName === "th").map(readerText), ["寄存器", "用途"]);
  assert.ok(nodes(root, node => node.tagName === "td").map(readerText).includes("栈顶, 指针"));
  assert.ok(nodes(root, node => node.tagName === "tfoot").map(readerText).includes("保留原表注释"));
  assert.equal(nodes(root, node => node.tagName === "unsafe").length, 0);
  assert.equal(nodes(root, node => node.properties.className?.includes("katex-error")).length, 0);
  assert.equal(nodes(root, node => node.properties.id === "lesson-fig:frame").length, 1);
  assert.equal(nodes(root, node => node.properties.href === "materials/reg.csv").length, 1);
});

test("LaTeX stdout preserves dollar signs and protects all literal code", () => {
  const input = [
    "\\begin{exercise}", "Read the RLE pattern:",
    "\\begin{stdout}", "#C Name: Glider", "x = 10, y = 8", "$2bo$3bo$b3o!", "\\end{stdout}%$",
    "", "Literal \\verb|$| and `\\verb|keep|`.", "", "\\end{exercise}",
  ].join("\n");
  const root = ast(input, "latex", { language: "Java" });
  assert.equal(nodes(root, node => node.properties.className?.includes("katex-error")).length, 0);
  const code = nodes(root, node => node.tagName === "code").map(readerText);
  assert.deepEqual(code, ["#C Name: Glider\nx = 10, y = 8\n$2bo$3bo$b3o!\n", "$", "\\verb|keep|"]);
  assert.match(root.children.map(readerText).join(" "), /练习 1/);
});

test("LaTeX display hides publisher controls and keeps slide references, exercise text, and figure steps", () => {
  const source = [
    "\\begin{frame}<1-2>[plain,label=overview]", "\\label{s:intro}", "\\frametitle{Original notes}",
    "\\scriptsize Text licensed for study.", "\\end{frame}", "", "\\inlineslide{s:intro}{}", "",
    "\\begin{exercise} %% source numbering", "Evaluate the expression.", "\\end{exercise}", "",
    "\\begin{stdout}[1, 2, 3]\\end{stdout}", "",
    "\\centering{\\begin{tabular}{@{}l@{}}",
    "\\includegraphics[width=\\ScaleIfNeeded]{figs/before} \\\\[2ex]",
    "\\multicolumn{1}{c}{\\texttt{u.split()}} \\\\",
    "\\multicolumn{1}{c}{$\\Downarrow$} \\\\[2ex]",
    "\\includegraphics[width=\\ScaleIfNeeded]{figs/after}",
    "\\end{tabular}}", "",
    '![Original panel](figs/third){height="\\\\FifthHeightScaleIfNeeded"}',
    '![Fixed width panel](figs/fourth){width="190pt"}',
  ].join("\n");
  const root = ast(source, "latex");
  const text = root.children.map(readerText).join("\n");
  assert.doesNotMatch(text, /\\(?:begin|end|inlineslide|scriptsize|centering)|ScaleIfNeeded|source numbering|190pt/);
  assert.match(text, /Text licensed for study/);
  assert.match(text, /Evaluate the expression/);
  assert.match(text, /u\.split\(\)/);
  assert.equal(nodes(root, node => node.tagName === "img").length, 4);
  assert.ok(nodes(root, node => node.tagName === "code").some(node => readerText(node).trim() === "[1, 2, 3]"));
  assert.ok(nodes(root, node => node.tagName === "a" && node.properties.href === "#s:intro").length);
});

test("reviewed translations pair each item without flattening lists", () => {
  const original = "- Check the left subtree.\n- Check the right subtree.";
  const chinese = "- 检查左子树。\n- 检查右子树。";
  const root = ast(original, undefined, { reviewed: { compare: true, pairs: [{ original, chinese, occurrence: 0, total: 1 }] } });
  const items = nodes(root, node => node.tagName === "li");
  assert.deepEqual(items.map(item => nodes(item, child => child.properties.lang === "zh-CN").map(readerText)), [["检查左子树。"], ["检查右子树。"]]);
});

test("upstream repeated id attributes retain the first target and produce unique rendered anchors", () => {
  const root = ast('<a id="example"></a>\n\n<p id="example">Example</p>\n\n## Again {#example}\n\n[Example](#example)');
  assert.deepEqual(nodes(root, node => node.properties.id).map(node => node.properties.id),
    ["lesson-example", "lesson-example-1", "lesson-example-2"]);
});

test("a reviewed chapter title keeps the published cross-reference anchor", () => {
  const chapter = { path: "19.floss.md", title: "附录：FLOSS {#floss}", body: "# 附录：FLOSS {#floss}\n\n开源软件。" };
  applyReadingEdition({ id: "bnu-python", revision: "03b44fd872f5da363b52b12b07a4fd343e6fd90e",
    metadata: { license: "CC-BY-SA-4.0" } }, chapter);
  const root = ast(chapter.teaching_reading, undefined, { outerTitle: chapter.title });
  assert.equal(chapter.title, "附录：自由与开源软件");
  assert.equal(nodes(root, node => node.properties.id === "lesson-floss").length, 1);
});

test("notebook fragments keep explicit cross-cell targets and namespace same-cell anchors", () => {
  assert.equal(readerFragment("cell-154-unification", "cell-177-"), "#cell-154-unification");
  assert.equal(readerFragment("footnote-label", "cell-177-"), "#cell-177-footnote-label");
  assert.equal(readerFragment("cell-154-unification", "lesson-"), "#lesson-cell-154-unification");
});

test("linked-list publisher imports become source links in prose", () => {
  const input = [
    "`\\cppimport{ods/SLList.Node}`",
    "\\pcodeimport{ods/SEList.get_location(i)}",
    "\\cppimport{ods/SEList.add(x)}",
  ].join("\n\n");
  const root = ast(input, "latex", { language: "Java" });
  assert.deepEqual(nodes(root, node => node.tagName === "a").map(node => node.properties.href),
    ["../cpp/SLList.h", "../python/ods/selist.py", "../cpp/SEList.h"]);
});

test("LaTeX chapter figure groups display all panels without creating empty headings", () => {
  const input = [
    "::::: figure", "::: center", "  -----------------",
    "  ![First](figs/selist-add-a){width=\"\\\\ScaleIfNeeded\"}",
    "  ![Second](figs/selist-add-b){width=\"\\\\ScaleIfNeeded\"}",
    "  -----------------", ":::", "", "\\figlabel{selist-add}", "",
    "::: caption", "Figure caption", ":::", ":::::",
  ].join("\n");
  const root = ast(input, "latex", { language: "Java" });
  assert.deepEqual(nodes(root, node => node.tagName === "img").map(node => node.properties.src),
    ["figs/selist-add-a", "figs/selist-add-b"]);
  assert.equal(nodes(root, node => /^h[1-6]$/.test(node.tagName)).length, 0);
});

test("reviewed bilingual prose keeps source anchors, lists, formulae and attachments", () => {
  const prose = "Follow the left child `u.left` while $x < y$ [source][code].";
  const pending = "Follow the right child `u.right` until the end.";
  const input = ["## Summary", prose, "1. " + pending, "## Summary", "![Tree](tree.png)", "[code]: source.java"].join("\n\n");
  const pairs = [
    { original: "## Summary", chinese: "## 查找小结", occurrence: 1, total: 2 },
    { original: prose, chinese: "若 $x < y$，沿左子节点 `u.left` [源码][code] 前进。", occurrence: 0, total: 1 },
    { original: "1. " + pending, chinese: "1. 沿右子节点 `u.right` 走到底。", occurrence: 0, total: 1 },
  ];
  const parallel = ast(input, undefined, { reviewed: { pairs, compare: true } });
  const rows = nodes(parallel, node => node.properties.dataReaderBlock === "bilingual-paragraph");
  assert.deepEqual(rows.map(row => nodes(row, node => node.tagName === "p").map(node => node.properties.lang)), [["en", "zh-CN"], ["en", "zh-CN"]]);
  assert.deepEqual(nodes(parallel, node => node.tagName === "h2").map(node => [node.properties.id, readerText(node)]),
    [["lesson-summary", "Summary"], ["lesson-summary-1", "查找小结"]]);
  assert.deepEqual(nodes(rows[0], node => node.tagName === "a").map(node => node.properties.href), ["source.java", "source.java"]);
  assert.equal(nodes(rows[0], node => node.properties.className?.includes("katex")).length, 2);
  assert.equal(nodes(parallel, node => node.tagName === "img").length, 1);
  const reading = ast(input, undefined, { reviewed: { pairs: [{ ...pairs[1], chinese: "删掉了源码与公式。" }, pairs[2]], compare: false } });
  const unresolved = nodes(reading, node => node.properties.dataReaderBlock === "untranslated-paragraph");
  assert.equal(unresolved.length, 1);
  assert.match(readerText(unresolved[0]), /本段待校译/);
  const body = reading.children.map(readerText).join(" ");
  assert.match(body, /沿右子节点/);
  assert.doesNotMatch(body, /Follow the right child/);
});

test("reviewed reading rejects changed source and licenses that disallow adaptation", () => {
  const { source, revision, path, sha256, license } = fallbacks.find(item => item.bilingual);
  assert.equal(bilingualReading(source, revision, path, sha256, license, "Changed source."), undefined);
  assert.equal(bilingualReading(source, revision, path, sha256, "CC-BY-ND-4.0", "Original text."), undefined);
});

test("reviewed prose on both sides of a displayed derivation keeps its original formula", () => {
  const equation = "$$\\begin{equation}\nT(n)=2n\\eqlabel{cost}\n\\end{equation}$$";
  const original = "The cost is bounded by " + equation + " because each item is visited twice.";
  const source = normalizeReaderMarkdown(original, undefined, [], "latex");
  const chinese = normalizeReaderMarkdown("成本的上界为 " + equation + " 因为每个元素都被访问两次。", undefined, [], "latex").trim();
  const pair = { original: source.trim(), chinese, occurrence: 0, total: 1 };
  const parallel = ast(original, "latex", { reviewed: { pairs: [pair], compare: true } });
  assert.equal(nodes(parallel, node => node.properties.dataReaderBlock === "bilingual-paragraph").length, 2);
  assert.equal(nodes(parallel, node => node.properties.className?.includes("katex-display")).length, 1);
  assert.equal(nodes(parallel, node => node.properties.id === "lesson-eq:cost").length, 1);
  const unchecked = ast(original, "latex", { reviewed: { pairs: [{ ...pair, chinese: chinese.replace("2n", "3n") }], compare: false } });
  assert.equal(nodes(unchecked, node => node.properties.dataReaderBlock === "untranslated-paragraph").length, 2);
});

test("ODS bit table keeps formulas, bit positions and continuation rows", () => {
  const rows = [
    "$2^w$ & \\texttt{1} & \\texttt{0000}",
    "\\texttt{z} (5) & & \\texttt{0101}",
    "\\texttt{x} (3) & & \\texttt{0011}",
    "$zx$ & & \\texttt{1111}",
    "$(zx)\\bmod 2^w$ & & \\texttt{1111}",
    "$15\\ddiv 4$ &&\n\\multicolumn{1}{@{}l|}{\\texttt{11}}",
  ];
  const markup = [
    "\\resizebox{.98\\textwidth}{!}{", "\\setlength{\\arrayrulewidth}{1pt}",
    "\\begin{tabular}{|lr@{}r|}\\hline", rows.join(" \\\\\n") + " \\\\\\hline", "\\end{tabular}}",
  ].join("\n");
  const root = ast(markup, "latex", { language: "Java", macros: odsMathMacros });
  const [last] = nodes(root, node => node.tagName === "tr").slice(-1);
  assert.equal(nodes(root, node => node.tagName === "tr").length, 7);
  assert.deepEqual(last.children.filter(node => node.tagName === "td").slice(1).map(readerText), ["", "11"]);
  assert.equal(nodes(root, node => node.properties.className?.includes("katex-error")).length, 0);
  assert.equal(nodes(root, node => node.tagName === "pre").length, 0);
});

test("ODS bibliography, figure layout and publisher math survive conversion", () => {
  const tick = String.fromCharCode(96);
  const root = ast([
    "The analysis [@w64; @k97v3 Section 5.3.2].", "",
    "\\centering{\\includegraphics[width=\\ScaleIfNeeded]{figs/meld}}", "",
    '![Heap](figs/heap){height="\\QuarterHeightScaleIfNeeded"}', "",
    "At most " + tick + "\\log " + tick + "{=latex}" + tick + "(n+1)" + tick + ".",
  ].join("\n"), "latex", { language: "Java" });
  assert.deepEqual(nodes(root, node => node.tagName === "img").map(node => node.properties.src), ["figs/meld", "figs/heap"]);
  assert.equal(nodes(root, node => node.tagName === "a" && node.properties.href === "ods.bib").length, 1);
  assert.equal(nodes(root, node => node.properties.className?.includes("katex")).length, 1);
  assert.doesNotMatch(root.children.map(readerText).join(" "), /\\centering|ScaleIfNeeded|\{=latex\}/);
});

test("ODS introduction keeps the original method between aligned paragraphs and resolves capitalized figure references", () => {
  const imports = "`\\javaimport{junk/Simple.snippet()}`{=latex} `\\cppimport{ods/Simple.snippet()}`{=latex}";
  const original = "Consider the following code: " + imports + " This method assigns each index.";
  const chinese = "下面是一段代码：" + imports + " 此方法将每个下标写入数组。";
  const normalize = text => normalizeReaderMarkdown(text, undefined, [], "latex", "Java").trim();
  const root = ast(original + "\n\n`\\Figref{dependencies}`{=latex} explains the order.\n\n\\figlabel{dependencies}",
    "latex", { language: "Java", reviewed: { compare: true, pairs: [
      { original: normalize(original), chinese: normalize(chinese), occurrence: 0, total: 1 },
    ] } });
  assert.deepEqual(nodes(root, node => node.properties.lang === "zh-CN").slice(0, 2).map(readerText),
    ["下面是一段代码：", "此方法将每个下标写入数组。"]);
  const code = nodes(root, node => node.tagName === "code");
  assert.equal(code.length, 1);
  assert.match(readerText(code[0]), /public static void snippet\(\) \{\n\tfor \(int i = 0; i < n; i\+\+\)\n\t\ta\[i\] = i;/);
  assert.ok(nodes(root, node => node.tagName === "a" && node.properties.href === "#fig:dependencies").length);
});

test("LaTeX display environments and numbered references work in prose and figures", () => {
  const codeFence = "~~~";
  const input = [
    "Set $$\\begin{equation}", "\\eqlabel{eq1}x=1", "\\end{equation}$$ as the base case.",
    "", "Then $$\\begin{eqnarray*}", "x &=& 1 \\\\", "y &=& x \\mbox{if $x=1$}", "\\end{eqnarray*}$$ applies.",
    "", "See " + String.fromCharCode(96) + "\\myeqref{eq1}" + String.fromCharCode(96) + "{=latex}.",
    "", '![Tree](figs/bst){width="\\HalfScaleIfNeeded"}',
    "", codeFence + "text", "$\\begin{equation}x\\end{equation}$", codeFence,
  ].join("\n");
  const root = ast(input, "latex");
  assert.equal(nodes(root, node => node.properties.className?.includes("katex-display")).length, 2);
  assert.equal(nodes(root, node => node.properties.className?.includes("katex-error")).length, 0);
  assert.ok(nodes(root, node => node.properties.id === "lesson-eq:eq1").length);
  assert.ok(nodes(root, node => node.properties.href === "#eq:eq1").length);
  assert.equal(nodes(root, node => node.tagName === "img").length, 1);
  assert.match(readerText(nodes(root, node => node.tagName === "code")[0]), /\\begin\{equation\}/);
});

test("teaching display suppresses YouTube without discarding nearby code, images or downloads", () => {
  const videoOnly = ast("# Lecture\n\n[Example from the lecture](https://youtu.be/example)\n\n<iframe src=\"https://www.youtube-nocookie.com/embed/example\"></iframe>",
    undefined, { hideYouTube: true });
  assert.match(videoOnly.children.map(readerText).join(" "), /站内没有对应正文/);
  assert.equal(nodes(videoOnly, node => ["a", "iframe"].includes(node.tagName)).length, 0);
  const mixed = ast([
    "# 练习", "", "[![流程图](flow.png)](https://youtube.com/watch?v=123) 考虑输入边界。",
    "", "[下载示例](https://example.org/example.zip) ![缩略图](https://i.ytimg.com/example.jpg)",
    "", "[下载记录](https://youtube.com.example.org/log.csv)", "", "```text", "https://youtube.com/watch?v=123", "```",
  ].join("\n"), undefined, { hideYouTube: true, outerTitle: "练习" });
  assert.match(mixed.children.map(readerText).join(" "), /考虑输入边界/);
  assert.doesNotMatch(mixed.children.map(readerText).join(" "), /站内没有对应正文/);
  assert.equal(nodes(mixed, node => node.tagName === "img").map(node => node.properties.src).join(), "flow.png");
  assert.deepEqual(nodes(mixed, node => node.tagName === "a").map(node => node.properties.href),
    ["https://example.org/example.zip", "https://youtube.com.example.org/log.csv"]);
  assert.equal(nodes(mixed, node => node.tagName === "span" && node.properties.id === "lesson-练习").length, 1);
  assert.match(readerText(nodes(mixed, node => node.tagName === "code")[0]), /youtube\.com/);
});

test("LaTeX reader resolves a known language and hides typesetter index entries only in prose", () => {
  const root = ast([
    "示例使用 \\lang{}。\\index{树@\\texttt{tree}}", "", "保留 $\\text{tree}$。", "",
    "```text", "\\index{example} \\lang{}", "```",
  ].join("\n"), "latex", { language: "Java" });
  assert.match(root.children.map(readerText).join(" "), /示例使用 Java。/);
  assert.doesNotMatch(root.children.map(readerText).join(" "), /树@/);
  assert.match(readerText(nodes(root, node => node.tagName === "code")[0]), /\\index\{example\} \\lang\{\}/);
});

test("an embedded video can be removed without discarding adjacent lesson text or a second tab", () => {
  const root = ast([
    '<iframe src="https://www.youtube.com/embed/example"></iframe>读者可以比较两种方案。',
    "",
    '<div data-reader-block="tabs">',
    '<div data-reader-block="tab" data-reader-title="视频"><iframe src="https://youtu.be/example"></iframe></div>',
    '<div data-reader-block="tab" data-reader-title="示例"><p><a href="https://example.org/code.zip">下载源码</a></p></div>',
    "</div>",
  ].join("\n"), undefined, { hideYouTube: true });
  assert.match(root.children.map(readerText).join(" "), /读者可以比较两种方案/);
  assert.deepEqual(nodes(root, node => node.properties.dataReaderBlock === "tab").map(node => node.properties.dataReaderTitle), ["示例"]);
  assert.deepEqual(nodes(root, node => node.tagName === "a").map(node => node.properties.href), ["https://example.org/code.zip"]);
});

test("TeX inline delimiters render as math in the imported Jekyll notes", () => {
  const tick = String.fromCharCode(96);
  const root = ast("模型有 \\(N\\) 个类别。命令中的 "+ tick + "\\(N\\)" + tick + " 是字面文本。", "jekyll");
  assert.equal(nodes(root, node => node.properties.className?.includes?.("katex")).length, 1);
  assert.equal(nodes(root, node => node.tagName === "code").map(readerText).join(""), "\\(N\\)");
});

test("bookdown section metadata stays out of the displayed title and retains explicit targets", () => {
  assert.equal(textbookHeadingTitle("11-introduction.Rmd", "(PART) 引言 {-}"), "引言");
  assert.equal(textbookHeadingTitle("11-introduction.md", "(PART) 引言 {-}"), "(PART) 引言 {-}");
  const root = ast("# (PART) 引言 {-}\n\n## 特权指令系统 {#sec-privileged-ISA}");
  const headings = nodes(root, n => n.tagName === "h1" || n.tagName === "h2");
  assert.deepEqual(headings.map(readerText), ["引言", "特权指令系统"]);
  assert.equal(headings[1].properties.id, "lesson-sec-privileged-ISA");
});

test("textbook reference macros link to existing anchors and describe external references", () => {
  const root = ast([
    "\\lemlabel{example}", "", "见 " + "\x60\\lemref{example}\x60\\{=latex\\}" + "；另见 \\figref{external}。",
  ].join("\n"), "latex");
  assert.equal(nodes(root, node => node.tagName === "a" && node.properties.href === "#lem:example").length, 1);
  const prose = root.children.map(readerText).join(" ");
  assert.match(prose, /原书插图（external）/);
  assert.doesNotMatch(prose, /figref|lemref|\{=latex\}/);
});

test("an attached multiline TeX delimiter does not absorb the next illustration", () => {
  const root = ast([
    "$$f(x)=\\begin{cases}", "1 & x\\ge 0 \\\\", "-1 & x<0", "\\end{cases}$$",
    "", "As shown here.", "", '<img src="step_function.png" alt="Step function" />',
    "", "$$\\sigma(x)=1/(1+e^{-x})$$",
  ].join("\n"), "jekyll");
  assert.equal(nodes(root, node => node.properties.className?.includes?.("katex")).length, 2);
  assert.equal(nodes(root, node => node.tagName === "img").length, 1);
  assert.match(root.children.map(readerText).join(" "), /As shown here/);
});

test("ODS math and publisher layout syntax preserve the figure and original table", () => {
  const root = ast([
    "整数除法 $a\\ddiv b=\\floor{a/b}$。", "",
    '![](figs/chainedhashtable){width="\\\\ScaleIfNeeded"}', "",
    "\\resizebox{.98\\textwidth}{!}{", "  \\setlength{\\arrayrulewidth}{1pt}",
    "  \\begin{tabular}{r}", "  42", "  \\end{tabular}}", "",
    "下一段仍在。", "", "\\newpage{}",
  ].join("\n"), "latex", { macros: { ...odsMathMacros } });
  const math = nodes(root, node => node.properties.className?.includes?.("katex"));
  assert.equal(math.length, 1);
  assert.ok(nodes(math[0], node => ["mi", "mo"].includes(node.tagName) && readerText(node) === "div").length);
  assert.deepEqual(nodes(root, node => node.tagName === "img").map(node => node.properties.src), ["figs/chainedhashtable"]);
  assert.equal(nodes(root, node => node.tagName === "details").length, 1);
  assert.doesNotMatch(root.children.filter(node => node.tagName !== "details").map(readerText).join(" "), /texwidth|resizebox|ScaleIfNeeded|newpage/);
});

test("LaTeX reading removes page setup while retaining formulas, references, and tabular values", () => {
  const root = ast([
    "\\fancypagestyle{plain}{%", "  \\fancyfoot[C]{license}", "}",
    "", "\\label{l:sample}", "", "见 `\\autoref{l:sample}`{=latex}，计算 $x^2$。",
    "", "  容器          访问", "  ------------  ------------", "  ArrayStack    $O(1)$", "",
  ].join("\n"), "latex");
  assert.equal(nodes(root, n => n.tagName === "a" && n.properties.href === "#l:sample").length, 1);
  assert.equal(nodes(root, n => n.properties.id === "lesson-l:sample").length, 1);
  assert.equal(nodes(root, n => n.properties.className?.includes?.("katex")).length, 2);
  assert.equal(nodes(root, n => n.tagName === "table").length, 1);
  assert.doesNotMatch(JSON.stringify(root), /fancypagestyle|fancyfoot/);
});

test("terminology corrections preserve code, formula and URL literals and respect source restrictions", () => {
  const text = "# 国家空间\n\n`国家空间` $国家空间$ [国家空间](https://example.org/国家空间)\n\n```text\n国家空间\n```";
  const updated = correctChineseTerms(text, "berkeley-cs188", "CC-BY-SA-4.0");
  assert.equal(updated, text.replace("# 国家空间", "# 状态空间").replace("[国家空间]", "[状态空间]"));
  assert.equal(correctChineseTerms(text, "berkeley-cs188", "CC-BY-NC-SA-4.0"), text);
  assert.equal(correctChineseTerms(text, "other-source", "CC-BY-SA-4.0"), text);
});

test("code groups preserve labels, language, exact indent and literal delimiters", () => {
  const code = "\tprintf(\"::: inside code\");  \n  return 0;\n";
  const root = ast(["::: code-group", "", "```cpp{1} [C++]", code, "```", "", "```bash [Linux]", "make all", "```", "", ":::"].join("\n"));
  const groups = nodes(root, node => node.properties.dataReaderBlock === "tabs");
  assert.equal(groups.length, 1);
  const blocks = nodes(groups[0], node => node.tagName === "code");
  assert.deepEqual(blocks.map(node => node.properties.dataReaderTitle), ["C++", "Linux"]);
  assert.deepEqual(blocks.map(node => node.properties.dataReaderLanguage), ["cpp", "bash"]);
  assert.equal(readerText(blocks[0]).replace(/\n$/, ""), code);
  assert.equal(readerText(blocks[1]).replace(/\n$/, ""), "make all");
});

test("VuePress and D2L groups keep the order of their tab panels", () => {
  const examples = [
    ["::: code-tabs", "@tab TypeScript", "```ts", "const n = 2", "```", "@tab Python", "```py", "n = 2", "```", ":::"],
    [":begin_tab:`TypeScript`", "```{.ts .input}", "const n = 2", "```", ":end_tab:", "", ":begin_tab:`Python`", "```py", "n = 2", "```", ":end_tab:"],
    ["<CodeGroup>", '<CodeGroupItem title="TypeScript">', "```ts", "const n = 2", "```", "</CodeGroupItem>",
      '<CodeGroupItem title="Python">', "```py", "n = 2", "```", "</CodeGroupItem>", "</CodeGroup>"],
  ];
  for (const example of examples) {
    const root = ast(example.join("\n"));
    const groups = nodes(root, node => node.properties.dataReaderBlock === "tabs");
    assert.equal(groups.length, 1);
    assert.deepEqual(nodes(groups[0], node => node.properties.dataReaderBlock === "tab").map(node => node.properties.dataReaderTitle),
      ["TypeScript", "Python"]);
    assert.equal(nodes(groups[0], node => node.tagName === "pre").length, 2);
  }
});

test("the pipeline supports details, alerts and MyST without running embedded HTML", () => {
  const root = ast([":::: note Practice", "", "::: details Answer {open}", "", "Use **one** value.", "", ":::", "", "::::", "",
    "> [!WARNING]", "> Check the result.", "", "```{tip}", "Check the formula $x^2$.", "```", "",
    '<img src="img.png" onerror="bad()" alt="Figure"><script>bad()</script><iframe src="https://example.com">hidden</iframe>',
    "", '<a href="javascript:bad()">Unsafe link</a>', "", '<pre>   raw &lt;tag&gt;</pre>'].join("\n"));
  assert.deepEqual(nodes(root, node => node.properties.dataReaderBlock?.startsWith?.("callout-")).map(node => node.properties.dataReaderBlock),
    ["callout-note", "callout-warning", "callout-tip"]);
  const [details] = nodes(root, node => node.tagName === "details");
  assert.equal(details.properties.open, true);
  assert.match(readerText(details), /Use one value/);
  assert.equal(nodes(root, node => node.tagName === "script" || node.tagName === "iframe").length, 0);
  const [image] = nodes(root, node => node.tagName === "img");
  assert.deepEqual(image.properties, { src: "img.png", alt: "Figure" });
  assert.ok(!nodes(root, node => node.tagName === "a")[0].properties.href);
  assert.equal(readerText(nodes(root, node => node.tagName === "pre").at(-1)), "   raw <tag>");
  assert.ok(nodes(root, node => node.properties.className?.includes?.("katex")).length);
});

test("localized headings, explicit anchors, GFM tables and inline footnotes retain navigable IDs", () => {
  const root = ast(["[TOC]", "", "## Section {#stable}", "", "| A | B |", "|---|---|", "| 1 | 2 |", "",
    "One reference.[^note] Another.^[Inline note.]", "", "[^note]: Footnote.", "", '<a name="upstream"></a>'].join("\n"));
  const [toc] = nodes(root, node => node.properties.dataReaderBlock === "toc");
  assert.equal(nodes(toc, node => node.tagName === "a")[0].properties.href, "#lesson-stable");
  assert.equal(nodes(root, node => node.tagName === "table").length, 1);
  assert.equal(nodes(root, node => node.properties.dataFootnoteRef !== undefined).length, 2);
  assert.ok(nodes(root, node => node.properties.id === "lesson-upstream").length);
  assert.ok(nodes(root, node => String(node.properties.id).startsWith("lesson-user-content-fn-")).length);
  assert.equal(new GithubSlugger().slug("Repeated Anchor"), "repeated-anchor");
});

test("Linux quiz options keep correct flags and explanations after parsing", () => {
  const root = ast([":::single-choice{#question} Which item?", "", '::option[`one`]{#a explanation="Try again."}',
    '::option[`two`]{#b .correct explanation="Two is correct."}', ":::"].join("\n"));
  const [quiz] = nodes(root, node => node.properties.dataReaderBlock === "single-choice");
  assert.equal(quiz.properties.id, "lesson-question");
  const choices = nodes(quiz, node => node.properties.dataReaderBlock === "option");
  assert.equal(choices.length, 2);
  assert.equal(choices[1].properties.dataReaderCorrect, "yes");
  assert.equal(choices[1].properties.dataReaderExplanation, "Two is correct.");
  assert.equal(readerText(nodes(choices[1], node => node.tagName === "code")[0]), "two");
});

test("editorial changes require the exact revision and license and preserve teaching links and attribution", () => {
  const entry = editorial.find(item => item.path === "docs/how-this-works.md");
  const [edit] = entry.edits.filter(item => item.version === "source" && item.reason.includes("维护者"));
  const example = "[CMake download](https://cmake.org/download/)\n\n" + edit.from;
  const apply = (revision, license) => readingEdition(entry.source, revision, entry.path, entry.sha256, license, example);
  const adapted = apply(entry.revision, entry.license);
  assert.match(adapted.source.body, /cmake\.org\/download/);
  assert.match(adapted.source.body, /Livia Lima/);
  assert.doesNotMatch(adapted.source.body, /Give her a shout out/);
  assert.equal(apply("different revision", entry.license), null);
  assert.equal(apply(entry.revision, "CC-BY-NC-ND-4.0"), null);
  assert.match(example, /Give her a shout out/);
  const source = "---\ncontributors:\n  - github: editor1\n    roles: [author]\n  - github: editor2\n---\n# Content";
  assert.deepEqual(chapterContributors(source), ["editor1", "editor2"]);
  assert.doesNotMatch(normalizeReaderMarkdown(source), /contributors:/);
});

test("MarkBind keeps local exercise and example fragments under their actual teaching topic", () => {
  const chapters = [
    "testing/text.md", "testing/regression/text.md", "testing/regression/what/text.md",
    "testing/regression/what/exercises.md", "testing/regression/what/q-tick-definition.md",
    "testing/testAutomation/text.md", "about/usage.md",
  ].map(path => ({ path }));
  const grouped = textbookStructure("markbind", chapters);
  assert.deepEqual(grouped.parts.get("testing/regression/text.md"), [
    "testing/regression/what/text.md", "testing/regression/what/exercises.md", "testing/regression/what/q-tick-definition.md",
  ]);
  assert.equal(grouped.root.has("testing/testAutomation/text.md"), false);
  assert.equal(grouped.root.has("about/usage.md"), false);
  assert.equal(textbookStructure("markdown", chapters).root.size, 0);
  assert.deepEqual(markBindResourcePaths([{ path: "git/commit/text.md",
    body: "<include src=\"resourcesPanel.md\" boilerplate />\n{{ show_git_tabs('_1') }}" }]), [
    { chapter: "git/commit/text.md", path: "git/commit/resources.md" },
    { chapter: "git/commit/text.md", path: "git/commit/sourcetree_1.md", inline: true },
    { chapter: "git/commit/text.md", path: "git/commit/cli_1.md", inline: true },
  ]);
});

test("published navigation placeholders yield real links, and code keeps literal templates", () => {
  const chapters = [
    { path: "jupyter-book/toc.md", title: "目录", source_url: "https://example.org/toc.md" },
    { path: "jupyter-book/topic/index.md", title: "主题", source_url: "https://example.org/topic/index.md" },
    { path: "python_scripts/practice.py", title: "练习", source_url: "https://example.org/python_scripts/practice.py" },
  ];
  const toc = "root: toc\nparts:\n- chapters:\n  - file: topic/index\n    sections:\n    - file: python_scripts/practice";
  assert.deepEqual(jupyterBookSectionLinks(toc, chapters[0], chapters), [chapters[1]]);
  const children = jupyterBookSectionLinks(toc, chapters[1], chapters);
  assert.deepEqual(children, [chapters[2]]);
  const body = [
    "```{tableofcontents}", "```", "", '::: {.toctree maxdepth="4"}', "intro", ":::",
    "", '<ChapterLink href="setup">安装</ChapterLink>', "", '<iframe src="https://player.vimeo.com/video/12345678"></iframe>',
    "", "```text", '<ChapterLink href="literal">keep</ChapterLink>', "```",
  ].join("\n");
  const formatted = normalizeReaderMarkdown(body, undefined, children);
  assert.match(formatted, /\[练习\]\(<https:\/\/example\.org\/python_scripts\/practice\.py>\)/);
  assert.match(formatted, /\[intro\]\(<intro>\)/);
  assert.match(formatted, /\[安装\]\(<setup>\)/);
  assert.match(formatted, /\[观看配套视频\]\(<https:\/\/player\.vimeo\.com\/video\/12345678>\)/);
  assert.match(formatted, /<ChapterLink href="literal">keep<\/ChapterLink>/);
});
