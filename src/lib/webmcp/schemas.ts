/**
 * WebMCP input and output contracts.
 *
 * Inputs: Zod schemas, passed straight to useWebMCP, which converts them to
 * JSON Schema for discovery and validates every call before the handler runs.
 * Outputs: Zod schemas converted to JSON Schema (useWebMCP's outputSchema must
 * be plain JSON Schema). Tests parse real results with the same Zod schemas.
 */
import { z } from "zod";
import { MAX_LIMIT, DEFAULT_LIMIT, RESEARCH_CATEGORIES } from "@/lib/portfolio/queries";

// ---------------------------------------------------------------------------
// Inputs (untrusted: bounded lengths, sizes and limits; unknown keys rejected)
// ---------------------------------------------------------------------------

const searchText = (max: number, description: string) =>
  z.string().trim().max(max).describe(description);

const limit = z
  .number()
  .int()
  .min(1)
  .max(MAX_LIMIT)
  .default(DEFAULT_LIMIT)
  .describe(`Maximum results to return (1-${MAX_LIMIT}, default ${DEFAULT_LIMIT}).`);

export const noInputSchema = z.object({}).strict();

export const findExperienceInputSchema = z
  .object({
    query: searchText(200, "Free-text keywords, e.g. 'voice assistant LLM'.").optional(),
    skills: z
      .array(z.string().trim().min(1).max(60))
      .max(10)
      .describe("Skills or technologies; exact tag matches rank highest.")
      .optional(),
    company: searchText(100, "Only return roles at organizations containing this name.")
      .min(1)
      .optional(),
    limit: limit.optional(),
  })
  .strict();

export const getProjectDetailsInputSchema = z
  .object({
    projectId: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .describe("Stable project ID, e.g. 'volunteerus'. Preferred when known.")
      .optional(),
    projectName: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .describe("Project name; matched case- and punctuation-insensitively.")
      .optional(),
  })
  .strict()
  .refine((v) => v.projectId !== undefined || v.projectName !== undefined, {
    message: "Provide projectId or projectName",
  });

export const getResearchInputSchema = z
  .object({
    query: searchText(200, "Free-text keywords.").optional(),
    topic: searchText(100, "Research domain or topic, e.g. 'LLM'.").optional(),
    type: z
      .enum(RESEARCH_CATEGORIES as [string, ...string[]])
      .describe("Research category present in the portfolio.")
      .optional(),
    limit: limit.optional(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

const link = z.object({ id: z.string(), label: z.string(), url: z.string() });
const period = z.object({ start: z.string(), end: z.string(), isCurrent: z.boolean() });
const searchMeta = {
  total: z.number().int().describe("Number of matching records before the limit."),
  returned: z.number().int(),
  ordering: z.enum(["relevance", "reverse_chronological"]),
};
const relevance = {
  matchedTerms: z.array(z.string()),
  relevanceScore: z
    .number()
    .describe("Additive keyword-match points. Not a probability or semantic similarity."),
};

export const profileData = z.object({
  name: z.string(),
  headline: z.string(),
  titles: z.array(z.string()),
  tagline: z.string(),
  summary: z.string(),
  currentRoles: z.array(
    z.object({ role: z.string(), organization: z.string(), experienceId: z.string() }),
  ),
  education: z.array(z.object({ institution: z.string(), field: z.string(), status: z.string() })),
  technicalSkills: z.array(z.string()),
  availability: z.string(),
  profileLinks: z.array(link),
  websiteUrl: z.string(),
});

export const experienceRecord = z.object({
  id: z.string(),
  organization: z.string(),
  role: z.string(),
  category: z.enum(["industry", "research_internship", "research_engineering"]),
  period,
  summary: z.string(),
  skillsAndTopics: z.array(z.string()),
  relatedProjectIds: z.array(z.string()),
  portfolioUrl: z.string(),
  ...relevance,
});

export const experienceData = z.object({ ...searchMeta, results: z.array(experienceRecord) });

export const projectData = z.object({
  matchedBy: z.enum(["id", "name"]),
  id: z.string(),
  name: z.string(),
  summary: z.string(),
  skillsAndTopics: z.array(z.string()),
  publicUrl: z.string(),
  repositoryUrl: z.string().nullable(),
  portfolioUrl: z.string(),
  relatedExperienceIds: z.array(z.string()),
});

export const researchRecord = z.object({
  id: z.string(),
  title: z.string(),
  institution: z.string(),
  category: z.enum(["research_internship", "research_engineering"]),
  period,
  summary: z.string(),
  skillsAndTopics: z.array(z.string()),
  publicationStatus: z
    .literal("none_listed")
    .describe("'none_listed' means the portfolio lists no publication for this record."),
  publications: z.array(z.object({ title: z.string(), url: z.string() })),
  portfolioUrl: z.string(),
  ...relevance,
});

export const researchData = z.object({ ...searchMeta, results: z.array(researchRecord) });

export const resumeData = z.object({
  title: z.string(),
  url: z.string(),
  format: z.string(),
  mimeType: z.string(),
  language: z.string().nullable(),
  lastUpdated: z.string().nullable(),
  version: z.string().nullable(),
});

export const contactData = z.object({
  email: z.string().nullable(),
  professionalProfiles: z.array(link),
  otherProfiles: z.array(link),
  websiteUrl: z.string(),
  note: z.string(),
});

const toolError = z.object({
  code: z.string(),
  message: z.string(),
  suggestions: z.array(z.string()).optional(),
});

/**
 * Application-level envelope. `success: false` is an expected domain outcome
 * (e.g. not found), not an execution failure. MCP requires an object root, so
 * this is one object with optional branches rather than a top-level union.
 */
export function envelope<T extends z.ZodType>(data: T) {
  return z
    .object({ success: z.boolean(), data: data.optional(), error: toolError.optional() })
    .refine((v) => (v.success ? v.data !== undefined : v.error !== undefined), {
      message: "success results carry data; failures carry error",
    });
}

export const outputSchemas = {
  get_profile: envelope(profileData),
  find_experience: envelope(experienceData),
  get_project_details: envelope(projectData),
  get_research: envelope(researchData),
  get_resume: envelope(resumeData),
  get_contact: envelope(contactData),
} as const;

/** JSON Schema for MCP `outputSchema` (object root, no $schema marker). */
export function toOutputJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { io: "output", target: "draft-7" }) as Record<
    string,
    unknown
  >;
  delete json.$schema;
  return json;
}
