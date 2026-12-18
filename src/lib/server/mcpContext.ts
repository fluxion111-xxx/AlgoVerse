import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export type McpRequestContext = {
  trustedUserId?: string;
  isBridgeCaller: boolean;
};

const mcpStorage = new AsyncLocalStorage<McpRequestContext>();

export function runWithMcpContext<T>(context: McpRequestContext, fn: () => Promise<T>): Promise<T> {
  return mcpStorage.run(context, fn);
}

export function getMcpContext(): McpRequestContext | undefined {
  return mcpStorage.getStore();
}

export function getMcpTrustedUserId(): string | undefined {
  return mcpStorage.getStore()?.trustedUserId;
}
