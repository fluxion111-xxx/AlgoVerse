import "server-only";
import { getKnowledgeTopic, knowledgeEntries, knowledgeTopicRoute } from "@/lib/knowledge";
import { getExperimentEngine, type EngineId } from "@/lib/experimentEngines";
import { experimentEvidence } from "@/lib/experiments/evidence";
import { counterexampleHref, matchCounterexample } from "@/lib/experiments/counterexamples";
import { buildComparisonRows } from "@/lib/experiments/reportBuilder";
import { getLabSpace, labSpaces } from "@/lib/labSpaces";
import { agentTools, prepareToolCall } from "./agentTools";
import {
  getExperimentSnapshot,
  getLearningActivity,
  getLearningProgress,
  listExperimentSnapshots,
  saveExperimentSnapshot,
} from "./experimentRecords";
import { getMcpContext } from "./mcpContext";
import { resourcePool, searchResources } from "./resourceCatalog";

function siteOrigin(): string {
  const raw = (process.env.ALGOVERSE_SITE_ORIGIN || process.env.NEXT_PUBLIC_SITE_ORIGIN || "http://localhost:3000").trim();
  return raw.replace(/\/+$/, "");
}

function absoluteSiteUrl(href: string): string {
  if (!href.startsWith("/")) return href;
  return `${siteOrigin()}${href}`;
}

function splitSearchTerms(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[\s,，、/|]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 1),
    ),
  ).slice(0, 6);
}

export type McpToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

export const mcpTools: readonly McpToolDefinition[] = [
  {
    name: "algoverse_search_knowledge",
    description: "在智算万象 PostgreSQL 教材库与课程知识点中执行真实全文检索，返回章节与直达链接。",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "检索关键词，如 排序、Belady、索引、Dijkstra" },
        limit: { type: "number", description: "返回条数（1-10，默认 5）" },
      },
      required: ["query"],
    },
  },
  {
    name: "algoverse_get_learning_profile",
    description: "读取当前用户在智算万象的真实学习进度、待复习错题列表及已保存的实验快照。",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "algoverse_run_experiment",
    description: "在服务端真实运行已注册的计算机实验计算引擎（如排序、寻路、页置换、CPU调度、KNN、K-Means、梯度下降等），返回可核验实测指标并自动保存为可复现快照。",
    inputSchema: {
      type: "object",
      properties: {
        tool: {
          type: "string",
          description: `可用引擎 ID：${agentTools.map((t) => `${t.tool}(${t.title})`).join("、")}`,
        },
        parameters: {
          type: "object",
          description: "实验参数对象；传空对象 {} 使用该引擎默认预设参数。",
        },
        title: { type: "string", description: "本次实验快照标题（可选）" },
      },
      required: ["tool"],
    },
  },
  {
    name: "algoverse_compare_snapshots",
    description: "对比两份已保存的真实实验快照，输出参数与实测指标差异及对照实验报告链接。",
    inputSchema: {
      type: "object",
      properties: {
        snapshotA: { type: "string", description: "第一份快照 UUID" },
        snapshotB: { type: "string", description: "第二份快照 UUID" },
      },
      required: ["snapshotA", "snapshotB"],
    },
  },
  {
    name: "algoverse_generate_counterexample",
    description: "针对学生的错误理解、错题或错误代码，构造可运行的反例实验场景并返回直达实验室验证链接。",
    inputSchema: {
      type: "object",
      properties: {
        topicId: { type: "string", description: "知识点 ID（可选）" },
        prompt: { type: "string", description: "错题题干、错误理解或异常现象描述" },
        room: { type: "string", description: "目标实验模块 ID（可选）" },
      },
      required: ["prompt"],
    },
  },
  {
    name: "algoverse_open_lab_scenario",
    description: "根据目标计算机实验领域定位智算万象 11 个专业实验模块之一，返回真实实验室入口链接与实验能力说明。",
    inputSchema: {
      type: "object",
      properties: {
        space: {
          type: "string",
          description: `实验模块 ID：${labSpaces.map((s) => `${s.id}(${s.name})`).join("、")}`,
        },
        topicId: { type: "string", description: "关联知识点 ID（可选）" },
      },
      required: ["space"],
    },
  },
];

export async function invokeMcpTool(name: string, args: Record<string, unknown> = {}) {
  switch (name) {
    case "algoverse_search_knowledge": {
      const query = typeof args.query === "string" ? args.query.trim().slice(0, 120) : "";
      if (!query) return { error: "请提供检索关键词 query。" };
      const limit = Math.max(1, Math.min(10, Number(args.limit) || 5));
      const terms = splitSearchTerms(query);
      const scoredTopics = knowledgeEntries
        .map((e) => {
          const hay = `${e.topic.title} ${e.topic.summary} ${e.topic.id} ${e.course.title}`.toLowerCase();
          let score = hay.includes(query.toLowerCase()) ? 10 : 0;
          for (const term of terms) {
            if (hay.includes(term)) score += term.length >= 3 ? 3 : 2;
          }
          return { e, score };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ e }) => {
          const href = knowledgeTopicRoute(e);
          return {
            kind: "topic",
            id: e.topic.id,
            title: `${e.course.title} · ${e.topic.title}`,
            summary: e.topic.summary,
            href,
            url: absoluteSiteUrl(href),
          };
        });

      let resources: { kind: string; id: string; title: string; chapter?: string; href: string; url: string }[] = [];
      try {
        const db = resourcePool();
        if (db) {
          const candidates = [query, ...terms.filter((t) => t !== query.toLowerCase() && t.length >= 2)];
          const seen = new Set<string>();
          for (const q of candidates) {
            if (resources.length >= limit) break;
            const found = await searchResources(db, {
              query: q,
              subject: "",
              kind: "",
              course: "",
              nonCommercial: true,
              page: 1,
              size: limit,
            });
            for (const r of found.resources) {
              if (resources.length >= limit) break;
              const first = r.matches[0];
              const dedupeKey = `${r.id}:${first?.path ?? ""}`;
              if (seen.has(dedupeKey)) continue;
              seen.add(dedupeKey);
              const params = new URLSearchParams({ source: r.id });
              if (first) params.set("chapter", first.path);
              const href = `/knowledge?${params.toString()}`;
              resources.push({
                kind: first ? "chapter" : "book",
                id: r.id,
                title: first ? `${first.title} · ${r.metadata.title}` : r.metadata.title,
                chapter: first?.path,
                href,
                url: absoluteSiteUrl(href),
              });
            }
          }
        }
      } catch {
        // Return curriculum topics even if resource catalog pool is temporarily unreachable.
      }

      return { query, topicCount: scoredTopics.length, resourceCount: resources.length, topics: scoredTopics, resources };
    }

    case "algoverse_get_learning_profile": {
      const [activity, progress, snapshots] = await Promise.all([
        getLearningActivity().catch(() => null),
        getLearningProgress().catch(() => null),
        listExperimentSnapshots().catch(() => []),
      ]);
      const readTopics = activity ? [...activity.readTopics] : [];
      const recentTopics = activity
        ? [...activity.activityAt.entries()]
            .sort((a, b) => b[1].localeCompare(a[1]))
            .slice(0, 6)
            .map(([topicId, lastAt]) => {
              const found = getKnowledgeTopic(topicId);
              return {
                topicId,
                title: found ? `${found.course.title} · ${found.topic.title}` : topicId,
                lastAt,
              };
            })
        : [];
      const mistakes: { topicId: string; topicTitle: string; exerciseId: string; attemptedAt?: string }[] = [];
      if (activity) {
        for (const [topicId, exercises] of Object.entries(activity.practice)) {
          const found = getKnowledgeTopic(topicId);
          for (const [exerciseId, correct] of Object.entries(exercises)) {
            if (correct === false) {
              mistakes.push({
                topicId,
                topicTitle: found ? found.topic.title : topicId,
                exerciseId,
                attemptedAt: activity.practiceDetails[topicId]?.[exerciseId]?.attemptedAt,
              });
            }
          }
        }
      }
      const engineSummary = progress
        ? Object.entries(progress.byEngine).map(([engineId, info]) => ({
            engineId,
            runCount: info?.count ?? 0,
            latestAt: info?.latest.completedAt,
          }))
        : [];
      return {
        identityBound: Boolean(getMcpContext()?.trustedUserId || readTopics.length || snapshots.length || mistakes.length),
        readTopicCount: readTopics.length,
        recentTopics,
        engineSummary,
        mistakeCount: mistakes.length,
        mistakes: mistakes.slice(0, 8),
        snapshotCount: snapshots.length,
        recentSnapshots: snapshots.slice(0, 6).map((s) => ({
          id: s.id,
          title: s.title,
          space: s.space,
          createdAt: s.createdAt,
          reportHref: `/experiments/snapshots/${s.id}`,
          reportUrl: absoluteSiteUrl(`/experiments/snapshots/${s.id}`),
          restoreHref: s.restoreHref,
          restoreUrl: absoluteSiteUrl(s.restoreHref),
        })),
      };
    }

    case "algoverse_run_experiment": {
      const toolId = typeof args.tool === "string" ? (args.tool.trim() as EngineId) : ("" as EngineId);
      const spec = agentTools.find((t) => t.tool === toolId);
      const engine = spec ? getExperimentEngine(spec.tool, spec.version) : undefined;
      if (!spec || !engine) {
        return {
          error: `未找到实验引擎 "${toolId}"`,
          availableTools: agentTools.map((t) => ({ tool: t.tool, title: t.title })),
        };
      }
      const rawParams = args.parameters && typeof args.parameters === "object" && !Array.isArray(args.parameters)
        ? args.parameters
        : "preset";
      const seed = Math.floor(Date.now() % 100000);
      const prepared = prepareToolCall(
        { tool: toolId, parameters: rawParams === "preset" || Object.keys(rawParams as object).length === 0 ? "preset" : rawParams },
        seed,
        { presetGoal: typeof args.title === "string" && args.title.trim() ? args.title.trim() : spec.title },
      );
      if (!prepared) return { error: `参数校验未通过，请参考 schema：${JSON.stringify(spec.inputSchema)}` };

      const results = engine.run(prepared.config as never);
      const metrics = experimentEvidence(results);
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(prepared.config as Record<string, unknown>)) {
        fields[`参数·${k}`] = typeof v === "string" ? v : JSON.stringify(v);
      }
      for (const [k, v] of Object.entries(metrics)) {
        fields[`实测·${k}`] = v;
      }
      fields.__engineConfigJson = JSON.stringify(prepared.config);

      let snapshotId: string | undefined;
      try {
        const snap = await saveExperimentSnapshot({
          title: typeof args.title === "string" && args.title.trim() ? args.title.trim().slice(0, 100) : `${spec.title}（阿洛实测）`,
          source: "research",
          space: "research",
          task: spec.tool,
          environment: { runtime: `服务端真实引擎 (${spec.tool} v${spec.version})`, engineId: spec.tool, engineVersion: spec.version },
          summary: `通过阿洛 MCP 真实运行 ${spec.title}。`,
          fields,
          restoreHref: `/experiments/create?engine=${encodeURIComponent(spec.tool)}`,
        });
        snapshotId = snap.id;
      } catch {
        // Saving snapshot requires authenticated/visitor identity; still return verified computation metrics.
      }

      const restoreHref = snapshotId
        ? `/experiments/create?engine=${encodeURIComponent(spec.tool)}&snapshot=${snapshotId}`
        : `/experiments/create?engine=${encodeURIComponent(spec.tool)}`;
      const reportHref = snapshotId ? `/experiments/snapshots/${snapshotId}` : undefined;
      return {
        verified: true,
        source: "server_engine_execution",
        tool: spec.tool,
        title: spec.title,
        config: prepared.config,
        metrics,
        snapshotId,
        reportHref,
        reportUrl: reportHref ? absoluteSiteUrl(reportHref) : undefined,
        restoreHref,
        restoreUrl: absoluteSiteUrl(restoreHref),
      };
    }

    case "algoverse_compare_snapshots": {
      const idA = typeof args.snapshotA === "string" ? args.snapshotA.trim() : "";
      const idB = typeof args.snapshotB === "string" ? args.snapshotB.trim() : "";
      const [a, b] = await Promise.all([getExperimentSnapshot(idA), getExperimentSnapshot(idB)]);
      if (!a || !b) return { error: "未找到指定的两份实验快照，请先确认快照 UUID。" };
      const diff = buildComparisonRows(a, b);
      const compareReportHref = `/experiments/snapshots/${a.id}?compareWith=${b.id}`;
      return {
        snapshotA: { id: a.id, title: a.title, space: a.space },
        snapshotB: { id: b.id, title: b.title, space: b.space },
        changedCount: diff.filter((r) => r.changed).length,
        diff,
        compareReportHref,
        compareReportUrl: absoluteSiteUrl(compareReportHref),
      };
    }

    case "algoverse_generate_counterexample": {
      const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
      if (!prompt) return { error: "请提供错题或误区描述 prompt。" };
      const topicId = typeof args.topicId === "string" ? args.topicId.trim() : undefined;
      const room = typeof args.room === "string" ? args.room.trim() : undefined;
      const template = matchCounterexample({ topicId, prompt, room });
      const labHref = counterexampleHref(template, { topicId, prompt });
      return {
        template,
        labHref,
        labUrl: absoluteSiteUrl(labHref),
      };
    }

    case "algoverse_open_lab_scenario": {
      const spaceId = typeof args.space === "string" ? args.space.trim() : "";
      const space = getLabSpace(spaceId);
      if (!space) {
        return {
          error: `未知实验模块 "${spaceId}"`,
          availableSpaces: labSpaces.map((s) => ({ id: s.id, name: s.name, caption: s.caption })),
        };
      }
      const topicId = typeof args.topicId === "string" ? args.topicId.trim() : undefined;
      const topic = topicId ? getKnowledgeTopic(topicId) : undefined;
      const params = new URLSearchParams();
      if (topic) params.set("topic", topic.topic.id);
      const suffix = params.toString();
      const href = suffix ? `/experiments/room/${space.id}?${suffix}` : `/experiments/room/${space.id}`;
      return {
        space: space.id,
        name: space.name,
        caption: space.caption,
        href,
        url: absoluteSiteUrl(href),
      };
    }

    default:
      return { error: `未知工具：${name}` };
  }
}

export async function handleMcpJsonRpc(payload: unknown) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
  }
  const req = payload as { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
  const id = req.id ?? null;

  if (req.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "algoverse-mcp-hub", version: "1.1.0" },
        instructions:
          "当学生询问智算万象课程教材、个人学习进度/错题、希望运行真实实验计算、对比实验快照、或针对错题构造反例实验时，请优先调用对应的 algoverse_* MCP 工具，严格依据工具返回的实测数据回答。给出站内跳转链接时，必须原样使用工具返回的 url / labUrl / reportUrl / restoreUrl / compareReportUrl 字段，严禁自行编造域名（例如 algoverse.space）。",
      },
    };
  }
  if (req.method === "notifications/initialized" || req.method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }
  if (req.method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: mcpTools } };
  }
  if (req.method === "tools/call") {
    const toolName = typeof req.params?.name === "string" ? req.params.name : "";
    const toolArgs = req.params?.arguments && typeof req.params.arguments === "object" && !Array.isArray(req.params.arguments)
      ? (req.params.arguments as Record<string, unknown>)
      : {};
    const data = await invokeMcpTool(toolName, toolArgs);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        isError: Boolean((data as { error?: unknown }).error),
      },
    };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${String(req.method)}` } };
}
