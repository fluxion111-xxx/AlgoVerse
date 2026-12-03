import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(id, context, next) {
    if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, context);
    if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
    return next(id, context);
  },
});

const { labSpaces } = await import("../src/lib/labSpaces.ts");
const { labDirectory } = await import("../src/lib/experimentCatalog.ts");
const { nativeLessons } = await import("../src/app/experiments/professional.ts");
const browserSuites = [
  "check-program-curriculum", "check-focused-experiments", "check-graphical-classrooms", "check-sequential-circuits", "check-raft-cases",
  "check-program-lessons", "check-structure-native-cases", "check-database-cases",
  "check-render-and-query-cases", "check-model-inspection", "check-visual-analysis", "check-course-migration",
].map(name => ({
  name, source: readFileSync(new URL(name + ".mjs", import.meta.url), "utf8"),
}));
console.log("# 实验中心公开课例逐项清单\n\n运行 `node scripts/audit-room-inventory.mjs` 可重新生成。统计公开工作台，排除自由练习与旧书签。末列指向真实浏览器操作脚本。本脚本只核对注册、资源和测试入口。运行结果见《实验中心程序与渲染复审》。");
for (const room of labSpaces) {
  const lessons = labDirectory.filter(item => item.space === room.id);
  console.log("\n## " + room.name + " · " + lessons.length + "\n\n| 课例 | 工作区或启动条件 | 知识点 | 浏览器操作 |\n|---|---|---|---|");
  for (const item of lessons) {
    const native = nativeLessons[item.id];
    if (!native || !item.topics.length) throw Error("Missing workspace or topic: " + item.id);
    if (native.path && !existsSync(resolve("public/professional", native.path.split(/[?#]/)[0]))) throw Error("Missing local asset: " + native.path);
    const entry = (native.path || native.view || native.sql).replace(/\s+/g, " ").replaceAll("|", "\\|");
    const topics = item.topics.map(({topic}) => topic.title).join("、");
    const suite = browserSuites.find(({source}) => source.includes('"' + item.id + '"') || source.includes("/" + item.id + '"'));
    if (!suite) throw Error("Missing browser test entry: " + item.id);
    console.log(`| [${item.title}](http://localhost:3000${item.route}) | \`${entry}\` | ${topics} | [操作脚本](../scripts/${suite.name}.mjs) |`);
  }
}
