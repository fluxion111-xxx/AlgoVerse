const books = {
  "cs3-course": {file: "cs3-tree-traversal.svg", alt: "二叉搜索树的九个节点，虚线箭头和三色标记说明前序、中序和后序遍历", caption: "二叉树遍历 · Moberg"},
  "merge-concepts": {file: "merge-runs.svg", alt: "归并两个有序区间，柱高是排序键，两种颜色标出各自来源", caption: "两段记录的归并结果"},
  "merge-implementation": {file: "ods-sllist.png", alt: "原书图 3.1，单链表在尾部追加 x，头尾指针随操作移动", caption: "补充教材原图 · Pat Morin"},
  "outer-join": {file: "join-row-flow.svg", alt: "左连接保留编号 03，找不到成绩时补为 NULL", caption: "左连接的记录流向"},
  "sqljs-api": {file: "sqljs-exec-flow.svg", alt: "JavaScript 经 SQL.js 调用 SQLite，返回成绩条数 2、平均分 66.5", caption: "从 db.exec 到结构化结果"},
};
const instruments = {
  join: ["join-matrix.svg", "同一组学生在 ON 与 WHERE 条件下的查询结果"],
  merge: ["merge-trace.svg", "同键取左与取右的两组记录轨迹"],
};
export function resourceFigure(resource, marker = "") {
  const book = Object.hasOwn(books,resource.id) ? books[resource.id] : null;
  if (!book) return '<span class="book-no-image">原始资料</span>';
  return `<img src="./visual-assets/${book.file}" alt="${book.alt}" ${marker} class="book-medium" data-book-medium="${resource.id}" decoding="async">`;
}
export function readerImage(resource) {
  const book = Object.hasOwn(books,resource.id) ? books[resource.id] : null;
  if (!book) return "";
  return `<figure class="reader-plate subject-plate">${resourceFigure(resource, "data-gallery-detail-image")}<figcaption>${book.caption} · <a href="./cinema/review.html#photos">图源与授权</a></figcaption></figure>`;
}
export function labFigure(lab) {
  if (!Object.hasOwn(instruments, lab.id)) return "";
  const [file, alt] = instruments[lab.id];
  return `<img src="./lab-visuals/${file}" alt="${alt}" decoding="async">`;
}
