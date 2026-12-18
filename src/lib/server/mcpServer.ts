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
  listExperimentSnapshots,
  saveExperimentSnapshot,
} from "./experimentRecords";
import { resourcePool, searchResources } from "./resourceCatalog";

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
      const matchedTopics = knowledgeEntries
        .filter((e) => `${e.topic.title} ${e.topic.summary} ${e.topic.id} ${e.course.title}`.toLowerCase().includes(query.toLowerCase()))
        .slice(0, limit)
        .map((e) => ({
          kind: "topic",
          id: e.topic.id,
          title: `${e.course.title} · ${e.topic.title}`,
          summary: e.topic.summary,
          href: knowledgeTopicRoute(e),
        }));

      let resources: { kind: string; id: string; title: string; chapter?: string; href: string }[] = [];
      try {
        const db = resourcePool();
        if (db) {
          const found = await searchResources(db, {
            query,
            subject: "",
            kind: "",
            course: "",
            nonCommercial: true,
            page: 1,
            size: limit,
          });
          resources = found.resources.slice(0, limit).map((r) => {
            const first = r.matches[0];
            const params = new URLSearchParams({ source: r.id });
            if (first) params.set("chapter", first.path);
            return {
              kind: first ? "chapter" : "book",
              id: r.id,
              title: first ? `${first.title} · ${r.metadata.title}` : r.metadata.title,
              chapter: first?.path,
              href: `/knowledge?${params.toString()}`,
            };
          });
        }
      } catch {
        // Return curriculum topics even if resource catalog pool is temporarily unreachable.
      }

      return { query, topicCount: matchedTopics.length, resourceCount: resources.length, topics: matchedTopics, resources };
    }

    case "algoverse_get_learning_profile": {
      const [activity, snapshots] = await Promise.all([
        getLearningActivity().catch(() => null),
        listExperimentSnapshots().catch(() => []),
      ]);
      return {
        progress: activity?.progress ?? [],
        recentTopics: activity?.recent?.slice(0, 6) ?? [],
        mistakeCount: activity?.mistakeCount ?? 0,
        mistakes: (activity?.mistakes ?? []).slice(0, 8),
        snapshotCount: snapshots.length,
        recentSnapshots: snapshots.slice(0, 6).map((s) => ({
          id: s.id,
          title: s.title,
          space: s.space,
          createdAt: s.createdAt,
          reportHref: `/experiments/snapshots/${s.id}`,
          restoreHref: s.restoreHref,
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
          restoreHref: `/experiments/create`,
        });
        snapshotId = snap.id;
      } catch {
        // Saving snapshot requires request cookie/session; still return verified computation metrics.
      }

      return {
        verified: true,
        source: "server_engine_execution",
        tool: spec.tool,
        title: spec.title,
        config: prepared.config,
        metrics,
        snapshotId,
        reportHref: snapshotId ? `/experiments/snapshots/${snapshotId}` : undefined,
      };
    }

    case "algoverse_compare_snapshots": {
      const idA = typeof args.snapshotA === "string" ? args.snapshotA.trim() : "";
      const idB = typeof args.snapshotB === "string" ? args.snapshotB.trim() : "";
      const [a, b] = await Promise.all([getExperimentSnapshot(idA), getExperimentSnapshot(idB)]);
      if (!a || !b) return { error: "未找到指定的两份实验快照，请先确认快照 UUID。" };
      const diff = buildComparisonRows(a, b);
      return {
        snapshotA: { id: a.id, title: a.title, space: a.space },
        snapshotB: { id: b.id, title: b.title, space: b.space },
        changedCount: diff.filter((r) => r.changed).length,
        diff,
        compareReportHref: `/experiments/snapshots/${a.id}?compareWith=${b.id}`,
      };
    }

    case "algoverse_generate_counterexample": {
      const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
      if (!prompt) return { error: "请提供错题或误区描述 prompt。" };
      const topicId = typeof args.topicId === "string" ? args.topicId.trim() : undefined;
      const room = typeof args.room === "string" ? args.room.trim() : undefined;
      const template = matchCounterexample({ topicId, prompt, room });
      return {
        template,
        labHref: counterexampleHref(template, { topicId, prompt }),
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
      return {
        space: space.id,
        name: space.name,
        caption: space.caption,
        href: suffix ? `/experiments/room/${space.id}?${suffix}` : `/experiments/room/${space.id}`,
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
        serverInfo: { name: "algoverse-mcp-hub", version: "1.0.0" },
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
