/**
 * The six portfolio WebMCP tools: names, descriptions, schemas and handlers.
 *
 * Handlers are plain functions over the query layer so they can be tested
 * without React or a WebMCP runtime. React registration lives in
 * src/components/webmcp/PortfolioWebMCPProvider.tsx.
 */
import type { z } from "zod";
import {
  findExperience,
  getContact,
  getProfile,
  getProjectDetails,
  getResearch,
  getResume,
  type QueryOptions,
  type ResearchCategory,
} from "@/lib/portfolio/queries";
import {
  findExperienceInputSchema,
  getProjectDetailsInputSchema,
  getResearchInputSchema,
  noInputSchema,
  outputSchemas,
  toOutputJsonSchema,
} from "./schemas";

export type PortfolioToolResult<T> =
  | { success: true; data: T }
  | { success: false; error: { code: string; message: string; suggestions?: string[] } };

export type PortfolioToolName = keyof typeof outputSchemas;

/** Every tool only reads static public content. */
export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  idempotentHint: true,
  destructiveHint: false,
  openWorldHint: false,
} as const;

type ToolDefinition<TInput extends z.ZodType> = {
  name: PortfolioToolName;
  title: string;
  description: string;
  inputSchema: TInput;
  outputSchema: Record<string, unknown>;
  execute: (input: z.output<TInput>, options?: QueryOptions) => PortfolioToolResult<unknown>;
};

const ok = <T>(data: T): PortfolioToolResult<T> => ({ success: true, data });

/** Origin of the page the tools are running on; undefined during SSR/tests. */
function runtimeOptions(options?: QueryOptions): QueryOptions {
  if (options?.baseUrl) return options;
  const origin = typeof window !== "undefined" ? window.location?.origin : undefined;
  return { ...options, baseUrl: origin && origin !== "null" ? origin : undefined };
}

export const getProfileTool: ToolDefinition<typeof noInputSchema> = {
  name: "get_profile",
  title: "Get professional profile",
  description:
    "Retrieve the website owner's public professional profile: name, headline, current role and " +
    "organization, summary, education, skills aggregated from their experience and project tags, " +
    "and public profile links. Returns only content published on the website.",
  inputSchema: noInputSchema,
  outputSchema: toOutputJsonSchema(outputSchemas.get_profile),
  execute: (_input, options) => ok(getProfile(runtimeOptions(options))),
};

export const findExperienceTool: ToolDefinition<typeof findExperienceInputSchema> = {
  name: "find_experience",
  title: "Search work experience",
  description:
    "Search the website owner's professional and research experience by keywords, skills or " +
    "organization. Matching is deterministic keyword matching (case- and punctuation-insensitive) " +
    "over role, organization, description and skill tags; exact skill-tag matches rank highest. " +
    "relevanceScore is keyword-match points, not a probability. With no filters, returns all " +
    "roles newest first. Returns an empty list when nothing matches.",
  inputSchema: findExperienceInputSchema,
  outputSchema: toOutputJsonSchema(outputSchemas.find_experience),
  execute: (input, options) => ok(findExperience(input, runtimeOptions(options))),
};

export const getProjectDetailsTool: ToolDefinition<typeof getProjectDetailsInputSchema> = {
  name: "get_project_details",
  title: "Get project details",
  description:
    "Retrieve a specific project from the portfolio by projectId (exact) or projectName " +
    "(case-insensitive; partial names accepted when unambiguous). Returns summary, technologies " +
    "and public links. If several projects match, returns error AMBIGUOUS_PROJECT with candidate " +
    "IDs; if none match, PROJECT_NOT_FOUND with available IDs. Fields not documented on the " +
    "website (architecture, metrics, status) are not returned.",
  inputSchema: getProjectDetailsInputSchema,
  outputSchema: toOutputJsonSchema(outputSchemas.get_project_details),
  execute: (input, options) => {
    const lookup = getProjectDetails(input, runtimeOptions(options));
    switch (lookup.status) {
      case "found":
        return ok({ matchedBy: lookup.matchedBy, ...lookup.project });
      case "ambiguous":
        return {
          success: false,
          error: {
            code: "AMBIGUOUS_PROJECT",
            message: `Several projects match: ${lookup.candidates
              .map((c) => `${c.name} (${c.id})`)
              .join(", ")}. Retry with projectId.`,
            suggestions: lookup.candidates.map((c) => c.id),
          },
        };
      case "not_found":
        return {
          success: false,
          error: {
            code: "PROJECT_NOT_FOUND",
            message: `No matching project. Available project IDs: ${lookup.availableProjectIds.join(", ")}.`,
            suggestions: lookup.suggestions.length ? lookup.suggestions : lookup.availableProjectIds,
          },
        };
    }
  },
};

export const getResearchTool: ToolDefinition<typeof getResearchInputSchema> = {
  name: "get_research",
  title: "Get research experience",
  description:
    "Retrieve the website owner's research roles (research internships and research engineering " +
    "positions), optionally filtered by query, topic or type. publicationStatus is 'none_listed' " +
    "when the website lists no publication; no publication is claimed beyond what is listed.",
  inputSchema: getResearchInputSchema,
  outputSchema: toOutputJsonSchema(outputSchemas.get_research),
  execute: (input, options) =>
    ok(
      getResearch(
        { ...input, type: input.type as ResearchCategory | undefined },
        runtimeOptions(options),
      ),
    ),
};

export const getResumeTool: ToolDefinition<typeof noInputSchema> = {
  name: "get_resume",
  title: "Get résumé link",
  description:
    "Get an absolute URL to the website owner's published résumé file (not its contents). " +
    "Metadata not recorded on the website (language, last updated, version) is null. " +
    "Returns error RESUME_UNAVAILABLE if no résumé is published.",
  inputSchema: noInputSchema,
  outputSchema: toOutputJsonSchema(outputSchemas.get_resume),
  execute: (_input, options) => {
    const resume = getResume(runtimeOptions(options));
    return resume
      ? ok(resume)
      : {
          success: false,
          error: { code: "RESUME_UNAVAILABLE", message: "No résumé is published on this website." },
        };
  },
};

export const getContactTool: ToolDefinition<typeof noInputSchema> = {
  name: "get_contact",
  title: "Get contact channels",
  description:
    "Retrieve professional contact channels and social profile links that are published on the " +
    "website. Read-only: does not send messages or submit forms. email is null when none is published.",
  inputSchema: noInputSchema,
  outputSchema: toOutputJsonSchema(outputSchemas.get_contact),
  execute: (_input, options) => ok(getContact(runtimeOptions(options))),
};

export const portfolioTools = [
  getProfileTool,
  findExperienceTool,
  getProjectDetailsTool,
  getResearchTool,
  getResumeTool,
  getContactTool,
] as const;

/**
 * MCP error formatting for genuine execution failures (as opposed to
 * `success: false` domain results). Input validation messages are passed
 * through because they help the agent fix its call; anything else is
 * replaced with a generic message so no internals or stack traces leak.
 */
export function formatToolError(error: Error) {
  const text = error.message.startsWith("Invalid tool input")
    ? error.message
    : "INTERNAL_ERROR: The tool failed unexpectedly. Please try again.";
  return { content: [{ type: "text" as const, text }], isError: true };
}
