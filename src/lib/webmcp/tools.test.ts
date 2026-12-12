import { describe, expect, it } from "vitest";
import {
  findExperienceInputSchema,
  getProjectDetailsInputSchema,
  getResearchInputSchema,
  noInputSchema,
  outputSchemas,
} from "./schemas";
import { formatToolError, portfolioTools, type PortfolioToolName } from "./tools";

const opts = { baseUrl: "https://portfolio.example" };

/** Representative valid calls for every tool (inputs as an agent would send them). */
export const SAMPLE_CALLS: Record<PortfolioToolName, Record<string, unknown>[]> = {
  get_profile: [{}],
  find_experience: [{}, { query: "voice assistant" }, { skills: ["TypeScript"], limit: 1 }, { company: "Nope" }],
  get_project_details: [{ projectId: "volunteerus" }, { projectName: "missing" }],
  get_research: [{}, { type: "research_internship" }, { topic: "LLM", limit: 1 }],
  get_resume: [{}],
  get_contact: [{}],
};

describe("tool definitions", () => {
  it("defines exactly the six stable snake_case tools", () => {
    expect(portfolioTools.map((t) => t.name)).toEqual([
      "get_profile",
      "find_experience",
      "get_project_details",
      "get_research",
      "get_resume",
      "get_contact",
    ]);
    for (const tool of portfolioTools) {
      expect(tool.name).toMatch(/^[a-z]+(_[a-z]+)*$/);
      expect(tool.description.length).toBeGreaterThan(40);
    }
  });

  it("publishes object-rooted JSON output schemas", () => {
    for (const tool of portfolioTools) {
      expect(tool.outputSchema.type).toBe("object");
      expect(tool.outputSchema.required).toEqual(["success"]);
      expect(tool.outputSchema).not.toHaveProperty("$schema");
    }
  });
});

describe("input schemas", () => {
  it.each([
    ["limit too high", findExperienceInputSchema, { limit: 21 }],
    ["limit zero", findExperienceInputSchema, { limit: 0 }],
    ["fractional limit", findExperienceInputSchema, { limit: 2.5 }],
    ["string limit", findExperienceInputSchema, { limit: "5" }],
    ["query too long", findExperienceInputSchema, { query: "x".repeat(201) }],
    ["too many skills", findExperienceInputSchema, { skills: Array(11).fill("a") }],
    ["empty skill", findExperienceInputSchema, { skills: [" "] }],
    ["skills not array", findExperienceInputSchema, { skills: "TypeScript" }],
    ["unknown key", findExperienceInputSchema, { role: "x" }],
    ["no identifier", getProjectDetailsInputSchema, {}],
    ["blank id", getProjectDetailsInputSchema, { projectId: "  " }],
    ["unknown research type", getResearchInputSchema, { type: "publication" }],
    ["args on no-arg tool", noInputSchema, { anything: true }],
  ])("rejects %s", (_label, schema, input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("applies defaults and trims strings", () => {
    expect(findExperienceInputSchema.parse({ query: "  llm " })).toEqual({ query: "llm", limit: 5 });
    expect(getResearchInputSchema.parse({ limit: undefined })).toEqual({ limit: 5 });
  });
});

describe("tool results", () => {
  /** Zod objects strip unknown keys, so equality after parsing proves no extra fields. */
  it("conform exactly to their output schemas", () => {
    for (const tool of portfolioTools) {
      for (const raw of SAMPLE_CALLS[tool.name]) {
        const input = tool.inputSchema.parse(raw);
        const result = (tool.execute as (i: unknown, o: typeof opts) => unknown)(input, opts);
        const parsed = outputSchemas[tool.name].parse(result);
        expect(parsed, `${tool.name} ${JSON.stringify(raw)}`).toEqual(result);
        expect(JSON.parse(JSON.stringify(result))).toEqual(result);
      }
    }
  });

  it("never include internal or private fields", () => {
    const forbidden = /imageUrl|imageWidth|imageHeight|process\.env|stack|password|token|secret|phone|address/i;
    for (const tool of portfolioTools) {
      for (const raw of SAMPLE_CALLS[tool.name]) {
        const result = (tool.execute as (i: unknown, o: typeof opts) => unknown)(
          tool.inputSchema.parse(raw),
          opts,
        );
        const keys = JSON.stringify(result).match(/"[A-Za-z]+":/g) ?? [];
        for (const key of keys) expect(key).not.toMatch(forbidden);
      }
    }
  });

  it("maps project lookups to domain errors", () => {
    const tool = portfolioTools[2];
    expect(tool.execute({ projectName: "nothing like this" }, opts)).toMatchObject({
      success: false,
      error: { code: "PROJECT_NOT_FOUND" },
    });
  });
});

describe("formatToolError", () => {
  it("passes validation messages through", () => {
    expect(formatToolError(new Error("Invalid tool input: bad limit"))).toEqual({
      content: [{ type: "text", text: "Invalid tool input: bad limit" }],
      isError: true,
    });
  });

  it("hides unexpected internal errors", () => {
    const result = formatToolError(new Error("ENOENT /secret/path at foo.ts:12"));
    expect(result.isError).toBe(true);
    expect(result.content[0].text).not.toContain("secret");
  });
});
