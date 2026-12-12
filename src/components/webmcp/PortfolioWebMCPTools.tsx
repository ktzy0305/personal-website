"use client";

/**
 * Hook-based registration of the six portfolio tools. Loaded lazily by
 * PortfolioWebMCPProvider so @mcp-b/react-webmcp, Zod and the schemas stay
 * out of the initial bundle.
 */
import { useWebMCP } from "@mcp-b/react-webmcp";
import type { z } from "zod";
import {
  findExperienceTool,
  formatToolError,
  getContactTool,
  getProfileTool,
  getProjectDetailsTool,
  getResearchTool,
  getResumeTool,
  READ_ONLY_ANNOTATIONS,
} from "@/lib/webmcp/tools";

type WebMCPConfig = Parameters<typeof useWebMCP>[0];
type OutputSchema = WebMCPConfig["outputSchema"];

type Definition = {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodType;
  outputSchema: Record<string, unknown>;
  execute: (input: never) => unknown;
};

/**
 * Registers one tool for the lifetime of the calling component. useWebMCP
 * owns registration and cleanup (AbortSignal on unmount, StrictMode-safe) and
 * only re-registers when the serialized descriptor changes. All inputs here
 * are module-level constants, so renders never trigger re-registration.
 */
function usePortfolioTool(definition: Definition) {
  useWebMCP({
    name: definition.name,
    title: definition.title,
    description: definition.description,
    inputSchema: definition.inputSchema as WebMCPConfig["inputSchema"],
    outputSchema: definition.outputSchema as OutputSchema,
    annotations: READ_ONLY_ANNOTATIONS,
    execute: (input) => definition.execute(input as never) as never,
    formatError: formatToolError,
  });
}

/** Six explicit hook calls (no loops/conditions) to satisfy the Rules of Hooks. */
export default function PortfolioWebMCPTools() {
  usePortfolioTool(getProfileTool);
  usePortfolioTool(findExperienceTool);
  usePortfolioTool(getProjectDetailsTool);
  usePortfolioTool(getResearchTool);
  usePortfolioTool(getResumeTool);
  usePortfolioTool(getContactTool);
  return null;
}
