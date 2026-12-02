const words = new Set(("SELECT DISTINCT AS FROM WHERE AND OR NOT BETWEEN IN IS NULL TRUE FALSE GROUP BY HAVING ORDER ASC DESC LIMIT OFFSET " +
  "LEFT INNER JOIN ON EXPLAIN ANALYZE COUNT SUM MIN MAX AVG COALESCE ROUND ORDERS CUSTOMERS O C ID CUSTOMER_ID " +
  "AMOUNT DISCOUNT STATUS REGION BUCKET N TOTAL MEAN").split(/\s+/));
const functions = new Set(["COUNT","SUM","MIN","MAX","AVG","COALESCE","ROUND"]);
const tokenPattern = /\s+|'(?:[^'\\\r\n]|'')*'|[A-Za-z_][A-Za-z_0-9]*|\d+(?:\.\d+)?|<>|!=|<=|>=|[(),.;=*<>+\-\/]/gy;
const indexPattern = /^CREATE INDEX (?:[A-Za-z][A-Za-z0-9_]{0,31}) ON orders \( (bucket|amount|status|customer_id|discount) \)$/i;
export const guideSelect = "SELECT id FROM orders WHERE bucket = 3;";
export const guidePlan = "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + guideSelect;

function tokens(source) {
  tokenPattern.lastIndex = 0;
  const result = [];
  while (tokenPattern.lastIndex < source.length) {
    const match = tokenPattern.exec(source);
    if (!match) throw new Error("含有不支持的 SQL 符号。");
    if (!/^\s+$/.test(match[0])) result.push(match[0]);
  }
  return result;
}

// Only the assistant uses this grammar. Manual work stays in the isolated PGlite session.
export function validateLiveReadSql(source) {
  if (typeof source !== "string" || source.length > 2048) throw Error("Query exceeds 2048 characters");
  const query = tokens(source);
  if (query.at(-1) === ";") query.pop();
  let explain = false, analyze = false;
  if (query[0]?.toUpperCase() === "EXPLAIN") {
    explain = true;
    query.shift();
    if (query[0]?.toUpperCase() === "ANALYZE") { analyze = true; query.shift(); }
  }
  const upper = query.map((word) => word.toUpperCase());
  const prohibited = new Set("INTO FOR COPY INSERT UPDATE DELETE TRUNCATE DROP ALTER CREATE EXECUTE CALL SET RESET GRANT REVOKE LOCK VACUUM DO".split(" "));
  if (upper[0] !== "SELECT" || upper.includes(";") || upper.some((word) => prohibited.has(word)) || /--|\/\*/.test(source)) throw Error("Use one read-only SELECT or EXPLAIN");
  let depth = 0;
  for (let i = 0; i < upper.length; i++) {
    if (upper[i] === "(") {
      const previous = upper[i - 1];
      if (/^[A-Z_]/.test(previous || "") && !functions.has(previous) && !["SELECT", "WHERE", "IN", "ON", "AND", "OR", "NOT", "HAVING", "FROM", "JOIN", "AS"].includes(previous)) throw Error("Unsupported query function");
      if (++depth > 12) throw Error("Query nesting is too deep");
    }
    if (upper[i] === ")" && --depth < 0) throw Error("Unbalanced SQL parentheses");
  }
  if (depth) throw Error("Unbalanced SQL parentheses");
  return { sql: query.join(" "), explain, analyze };
}

export function validateStudioSql(source) {
  if (typeof source !== "string" || !source.trim() || source.length > 2048) throw new Error("SQL 最多 2048 字符。");
  const pieces = [[]];
  for (const token of tokens(source)) {
    if (token === ";") {
      if (!pieces.at(-1).length) throw new Error("请移除空语句。");
      pieces.push([]);
    } else pieces.at(-1).push(token);
  }
  if (!pieces.at(-1).length) pieces.pop();
  const query = pieces.pop() || [];
  const index = pieces.length === 1 ? pieces[0].join(" ") : "";
  if (pieces.length > 1 || (index && !indexPattern.test(index))) throw new Error("查询前可建一个索引。");
  const explain = query[0]?.toUpperCase() === "EXPLAIN";
  if (explain) {
    query.shift();
    if (query[0]?.toUpperCase() === "ANALYZE") query.shift();
  }
  const upper = query.map(token => token.toUpperCase());
  if (upper[0] !== "SELECT" || upper.filter(t=>t==="SELECT").length !== 1 || upper.filter(t=>t==="FROM").length !== 1 ||
      upper.filter(t=>t==="JOIN").length > 1 || upper.filter(t=>t==="EXPLAIN" || t==="ANALYZE").length) {
    throw new Error("请写一条单层查询。");
  }
  let depth = 0;
  let relation = false;
  for (let i = 0; i < upper.length; i++) {
    const t = upper[i];
    if (/^[A-Z_]/.test(t) && !words.has(t)) throw new Error("仅支持本课的表和函数。");
    if ((t === "FROM" || t === "JOIN") && !["ORDERS","CUSTOMERS"].includes(upper[i+1])) throw new Error("请选择课内数据表。");
    if (t === "FROM" || t === "JOIN") relation = true;
    if (["WHERE","ORDER","GROUP","HAVING","LIMIT","OFFSET"].includes(t)) relation = false;
    if (t === "," && relation && depth === 0) throw new Error("请用 JOIN 写连接。");
    if (t === "." && !["O","C","ORDERS","CUSTOMERS"].includes(upper[i-1])) throw new Error("仅支持表名加字段名。");
    if (t === "(") {
      const previous = upper[i-1];
      if (/^[A-Z]/.test(previous || "") && !functions.has(previous) && !["SELECT","ON","WHERE","HAVING","IN","NOT","AND","OR","BY","AS","DISTINCT"].includes(previous)) {
        throw new Error("该函数未开放。");
      }
      if (++depth > 8) throw new Error("括号层级过多。");
    }
    if (t === ")" && --depth < 0) throw new Error("括号不匹配。");
  }
  if (depth) throw new Error("括号不匹配。");
  if (upper.includes("JOIN")) {
    // Only the classroom foreign key is indexed by the fixture's cardinality.
    // This also keeps repeated comparisons bounded when verifying a saved run.
    const first = upper.indexOf("FROM");
    const stop = upper.findIndex((t,i)=>i>first && ["WHERE","ORDER","GROUP","HAVING","LIMIT","OFFSET"].includes(t));
    const clause = upper.slice(first, stop<0 ? undefined : stop).join(" ");
    const join = /^FROM (CUSTOMERS(?: (?:AS )?C)?|ORDERS(?: (?:AS )?O)?) (?:LEFT |INNER )?JOIN (CUSTOMERS(?: (?:AS )?C)?|ORDERS(?: (?:AS )?O)?) ON ((?:C|CUSTOMERS) \. ID|(?:O|ORDERS) \. CUSTOMER_ID) = ((?:C|CUSTOMERS) \. ID|(?:O|ORDERS) \. CUSTOMER_ID)(?: AND (?:O|ORDERS) \. (?:AMOUNT|DISCOUNT|BUCKET) (?:=|>|>=|<|<=) \d{1,5})?$/;
    const match = join.exec(clause);
    if (!match || match[1][0]===match[2][0] || match[3][0]===match[4][0]) throw new Error("请按客户编号连接两表。");
  }
  // Reassemble tokens to preserve string literals and prevent comment/identifier fusion.
  return { sql: query.join(" "), index, explain };
}

function planSteps(node, depth=0) {
  return [[String(depth), node["Node Type"], node["Index Name"] || node["Relation Name"] || "—", String(node["Plan Rows"]),
    String(node["Actual Rows"]), String(node["Rows Removed by Filter"] ?? 0)], ...(node.Plans ?? []).flatMap(child=>planSteps(child,depth+1))];
}
export async function runStudioSql(db, source, rows=12000) {
  const { sql, index, explain } = validateStudioSql(source);
  if (!Number.isInteger(rows) || rows < 1000 || rows > 50000) throw new Error("样本行数超出范围。");
  await db.exec("SET statement_timeout = '3s'; CREATE TEMP TABLE customers(id int, region text); CREATE TEMP TABLE orders(id int, customer_id int, bucket int, amount int, discount int, status text);");
  await db.exec("INSERT INTO customers SELECT n, (ARRAY['east','west','south'])[1+n%3] FROM generate_series(1,128) n");
  await db.query("INSERT INTO orders SELECT n, 1+n%120, 1+n%1000, (n*7)%151, CASE WHEN n%5=0 THEN NULL ELSE n%3 END, (ARRAY['new','paid','closed'])[1+n%3] FROM generate_series(1,$1::int) n", [rows]);
  if (index) await db.exec(index);
  await db.exec("ANALYZE orders; ANALYZE customers;");
  const result = await db.query("EXPLAIN (ANALYZE, FORMAT JSON, TIMING OFF) " + sql);
  const node = result.rows[0]["QUERY PLAN"][0].Plan;
  const plans = planSteps(node);
  let columns = ["层级","执行节点","表或索引","估算行数","实际行数","过滤行数"];
  let steps = plans;
  if (!explain) {
    // Array row mode preserves duplicate column names in joins.
    const table = await db.query("SELECT * FROM (" + sql + ") AS studio_result LIMIT 80", [], {rowMode:"array"});
    columns = table.fields.map(f=>f.name);
    if (columns.length > 24 || columns.some(name=>name.length>96)) throw new Error("列数或列名超限。");
    steps = [];
    let size = 0;
    for (const row of table.rows) {
      const cells = row.map(value=>value == null ? "NULL" : String(value).slice(0,300));
      size += JSON.stringify(cells).length;
      if (size > 36000) break;
      steps.push(cells);
    }
  }
  const version = (await db.query("SHOW server_version")).rows[0].server_version;
  return { columns, steps, runtimeVersion:"PostgreSQL "+version+" / PGlite 0.6.1", parameters:{source,"样本行数":rows},
    metrics:{"返回行数":node["Actual Rows"],...(explain?{}:{"展示行数":steps.length}),"根节点":node["Node Type"],"计划成本":node["Total Cost"]} };
}
