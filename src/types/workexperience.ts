/**
 * How a role is labelled in the portfolio. Research categories are set
 * explicitly in data/experience.json, never inferred from descriptions.
 *
 * Single source of truth: the types, the WebMCP Zod enums and the llms.txt
 * labels are all derived from these arrays. Add a category here only.
 */
export const RESEARCH_CATEGORIES = ["research_internship", "research_engineering"] as const;
export const EXPERIENCE_CATEGORIES = ["industry", ...RESEARCH_CATEGORIES] as const;

export type ResearchCategory = (typeof RESEARCH_CATEGORIES)[number];
export type ExperienceCategory = (typeof EXPERIENCE_CATEGORIES)[number];

export type Publication = { title: string; url: string };

export type WorkExperience = {
  /** Stable, URL-safe identifier. Do not change once published. */
  id: string;
  category: ExperienceCategory;
  organization: string;
  role: string;
  start: string;
  end: string;
  description: string;
  tags: string[];
  /** Project IDs this role produced. Projects derive the reverse link from this. */
  projectIds?: string[];
  /** Publications from this role, if any are listed on the site. */
  publications?: Publication[];
};
