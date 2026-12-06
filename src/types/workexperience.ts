/**
 * How a role is labelled in the portfolio. Research categories are set
 * explicitly in data/experience.json, never inferred from descriptions.
 */
export type ExperienceCategory =
  | "industry"
  | "research_internship"
  | "research_engineering";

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
};
