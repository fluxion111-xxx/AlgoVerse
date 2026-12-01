const csvInput = /^\s*(?:[A-Za-z_]\w*\s*<-\s*)?(?:readr::)?read_csv\(\s*(["'])([^"'\r\n]+\.csv)\1\s*\)/m;
const localCsvPath = /^(?:\.\/)?(?:[\w.-]+\/)*[\w.-]+\.csv$/;
const escapeHtml = (value) => value.replace(/[&<>"]/g,
  char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);

function csvReference(body) {
  const reference = csvInput.exec(body)?.[2];
  if (reference && localCsvPath.test(reference) && !reference.split("/").includes("..")) {
    return reference.replace(/^\.\//, "");
  }
}

/** @param {string} body */
export function bookdownCsvReferences(body) {
  return [...new Set([...body.matchAll(/^ *`{3,}\{r\b[^\r\n]*\}\r?\n([\s\S]*?)^ *`{3,}[ \t]*$/gm)]
    .flatMap(match => csvReference(match[1]) ?? []))];
}

function parseCsv(source) {
  const input = source.replace(/^\uFEFF/, "");
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/y;
  const rows = [];
  let row = [];
  for (let cursor = 0; cursor <= input.length;) {
    field.lastIndex = cursor;
    const match = field.exec(input);
    if (!match) return;
    row.push(match[1]?.replaceAll('""', '"') ?? match[2]);
    if (match[3] !== ",") {
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    }
    if (rows.length > 500 || row.length > 60) return;
    if (!match[3]) break;
    cursor = field.lastIndex;
  }
  if (!rows.length || rows.length > 500 || rows[0].length > 60 || rows.some(items => items.length !== rows[0].length)) return;
  return rows;
}

function tableHtml(csv, chunk, caption) {
  const rows = parseCsv(csv);
  if (!rows) return;
  const columns = rows.shift();
  const extraHeaders = [...chunk.matchAll(/\badd_header_row\(\s*values\s*=\s*c\(([^\r\n]*)\)\s*,\s*colwidths\s*=\s*c\(([\d, ]+)\)/g)]
    .map(match => {
      const labels = [...match[1].matchAll(/(["'])(.*?)\1/g)].map(label => label[2]);
      const widths = match[2].split(",").map(Number);
      if (widths.length !== labels.length || widths.some(n => n < 1) || widths.reduce((sum, n) => sum + n, 0) !== columns.length) return "";
      return "<tr>" + labels.map((label, index) => '<th colspan="' + widths[index] + '">' + escapeHtml(label) + "</th>").join("") + "</tr>";
    }).reverse().join("");
  const cells = (row, type) =>
    "<tr>" + row.map(value => "<" + type + ">" + escapeHtml(value).replace(/\r?\n/g, "<br>") + "</" + type + ">").join("") + "</tr>";
  const header = extraHeaders + (/\bdelete_part\(\s*part\s*=\s*["']header["']/.test(chunk) ? "" : cells(columns, "th"));
  const notes = [...chunk.matchAll(/\bfootnote\([^\r\n]*?\bvalue\s*=\s*as_paragraph\(c\((["'])(.*?)\1\)\)/g)]
    .map(note => '<tr><td colspan="' + columns.length + '">' + escapeHtml(note[2]) + "</td></tr>").join("");
  return "<table>" + (caption ? "<caption>" + escapeHtml(caption) + "</caption>" : "") +
    (header ? "<thead>" + header + "</thead>" : "") + "<tbody>" + rows.map(row => cells(row, "td")).join("") +
    "</tbody>" + (notes ? "<tfoot>" + notes + "</tfoot>" : "") + "</table>";
}

const chunkInfo = /^\{r(?:[ \t]+([\w.-]+))?\s*(.*?)\}$/;

/**
 * @param {string} info
 * @param {string} body
 * @param {Readonly<Record<string, string>>} [tables]
 * @returns {{type: "figure", label?: string, reference: string, caption: string} |
 * {type: "table", label?: string, reference: string, caption: string, html?: string} | {type: "setup", label?: undefined} | undefined}
 */
export function bookdownChunk(info, body, tables) {
  const chunk = chunkInfo.exec(info);
  if (!chunk) return;
  const [, label, options] = chunk;
  const image = /^\s*knitr::include_graphics\(\s*(["'])([^"'\r\n]+)\1\s*\)\s*$/.exec(body);
  if (image) {
    const caption = /\bfig\.cap\s*=\s*(["'])(.*?)\1/.exec(options)?.[2] ?? "";
    return { type: "figure", label, reference: image[2], caption };
  }
  const reference = csvReference(body);
  if (reference) {
    const caption = /\btab\.cap\s*=\s*(["'])(.*?)\1/.exec(options)?.[2] ??
      /\bset_caption\(\s*caption\s*=\s*(["'])(.*?)\1/.exec(body)?.[2] ?? "";
    const csv = tables && Object.hasOwn(tables, reference) ? tables[reference] : undefined;
    return { type: "table", label, reference, caption, html: csv && tableHtml(csv, body, caption) };
  }
  if (label === "setup" && /\binclude\s*=\s*FALSE\b/.test(options)) return { type: "setup" };
}
