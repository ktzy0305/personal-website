/**
 * Query and retrieval functions over portfolio content.
 *
 * Pure and framework-free: no React, no WebMCP, no network. Every function
 * builds its output from an explicit allowlist of fields so that adding a
 * field to the JSON data never leaks it through the tools by accident.
 */
import { portfolioContent, type PortfolioContent } from "./content";
import { compact, containsPhrase, dateRank, normalize, sameLabel, tokenize } from "./text";
import type { WorkExperience } from "@/types/workexperience";
import type { Project } from "@/types/project";

export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 20;

/**
 * Keyword weights for experience/research ranking. Scores are additive
 * keyword-match points, not probabilities or semantic similarity.
 */
export const SCORE_WEIGHTS = {
  exactSkill: 10, // requested skill equals a tag
  skillInText: 4, // requested skill appears as a phrase in role/description
  tagToken: 5, // query token found in tags
  roleToken: 3, // query token found in role title
  organizationToken: 3, // query token found in organization name
  descriptionToken: 1, // query token found in description
  fullPhrase: 4, // whole multi-word query appears verbatim in a field
} as const;

// ---------------------------------------------------------------------------
// Output types (plain JSON-serializable data)
// ---------------------------------------------------------------------------

export type Period = { start: string; end: string; isCurrent: boolean };

export type ProfileInfo = {
  name: string;
  headline: string;
  titles: string[];
  tagline: string;
  summary: string;
  currentRoles: { role: string; organization: string; experienceId: string }[];
  education: { institution: string; field: string; status: string }[];
  technicalSkills: string[];
  availability: string;
  profileLinks: { id: string; label: string; url: string }[];
  websiteUrl: string;
};

export type ExperienceRecord = {
  id: string;
  organization: string;
  role: string;
  category: WorkExperience["category"];
  period: Period;
  summary: string;
  skillsAndTopics: string[];
  relatedProjectIds: string[];
  portfolioUrl: string;
  matchedTerms: string[];
  relevanceScore: number;
};

export type SearchResult<T> = {
  total: number;
  returned: number;
  ordering: "relevance" | "reverse_chronological";
  results: T[];
};

export type ProjectDetails = {
  id: string;
  name: string;
  summary: string;
  skillsAndTopics: string[];
  publicUrl: string;
  repositoryUrl: string | null;
  portfolioUrl: string;
  relatedExperienceIds: string[];
};

export type ProjectLookup =
  | { status: "found"; matchedBy: "id" | "name"; project: ProjectDetails }
  | { status: "ambiguous"; candidates: { id: string; name: string }[] }
  | { status: "not_found"; availableProjectIds: string[]; suggestions: string[] };

export type ResearchCategory = "research_internship" | "research_engineering";

export type ResearchRecord = {
  id: string;
  title: string;
  institution: string;
  category: ResearchCategory;
  period: Period;
  summary: string;
  skillsAndTopics: string[];
  /** "none_listed": the portfolio lists no publication for this record. */
  publicationStatus: "none_listed";
  publications: { title: string; url: string }[];
  portfolioUrl: string;
  matchedTerms: string[];
  relevanceScore: number;
};

export type ResumeInfo = {
  title: string;
  url: string;
  format: string;
  mimeType: string;
  language: string | null;
  lastUpdated: string | null;
  version: string | null;
};

export type ContactInfo = {
  email: string | null;
  professionalProfiles: { id: string; label: string; url: string }[];
  otherProfiles: { id: string; label: string; url: string }[];
  websiteUrl: string;
  note: string;
};

export type QueryOptions = {
  content?: PortfolioContent;
  /** Origin to resolve site-relative URLs against, e.g. window.location.origin. */
  baseUrl?: string;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Use the runtime origin when it is a valid http(s) URL, else the configured site URL. */
export function resolveBaseUrl(siteUrl: string, override?: string): string {
  for (const candidate of [override, siteUrl]) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
    } catch {
      // fall through to the next candidate
    }
  }
  throw new Error("No valid base URL configured for the portfolio");
}

export function toAbsoluteUrl(path: string, baseUrl: string): string {
  return new URL(path, `${baseUrl}/`).toString();
}

/** Clamp an untrusted limit into [1, MAX_LIMIT]; fall back to the default. */
export function clampLimit(limit: unknown): number {
  if (typeof limit !== "number" || !Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)));
}

function periodOf(e: WorkExperience): Period {
  return { start: e.start, end: e.end, isCurrent: normalize(e.end) === "present" };
}

function byRecency(a: WorkExperience, b: WorkExperience): number {
  return (
    dateRank(b.end) - dateRank(a.end) ||
    dateRank(b.start) - dateRank(a.start) ||
    a.id.localeCompare(b.id)
  );
}

function setup(options: QueryOptions) {
  const content = options.content ?? portfolioContent;
  const baseUrl = resolveBaseUrl(content.profile.siteUrl, options.baseUrl);
  return { content, baseUrl };
}

type Scored = { score: number; matchedTerms: string[] };

/** Additive keyword scoring over one experience record. Deterministic. */
export function scoreExperience(
  e: WorkExperience,
  query: string | undefined,
  skills: string[] | undefined,
): Scored {
  let score = 0;
  const matched: string[] = [];
  const tagTokens = new Set(e.tags.flatMap((t) => tokenize(t)));
  const roleTokens = new Set(tokenize(e.role));
  const orgTokens = new Set(tokenize(e.organization));
  const descTokens = new Set(tokenize(e.description));

  for (const skill of skills ?? []) {
    if (!normalize(skill)) continue;
    if (e.tags.some((t) => sameLabel(t, skill))) {
      score += SCORE_WEIGHTS.exactSkill;
      matched.push(skill);
    } else if (containsPhrase(`${e.role} ${e.description}`, skill)) {
      score += SCORE_WEIGHTS.skillInText;
      matched.push(skill);
    }
  }

  if (query) {
    for (const token of tokenize(query)) {
      let tokenScore = 0;
      if (tagTokens.has(token)) tokenScore += SCORE_WEIGHTS.tagToken;
      if (roleTokens.has(token)) tokenScore += SCORE_WEIGHTS.roleToken;
      if (orgTokens.has(token)) tokenScore += SCORE_WEIGHTS.organizationToken;
      if (descTokens.has(token)) tokenScore += SCORE_WEIGHTS.descriptionToken;
      if (tokenScore > 0) {
        score += tokenScore;
        matched.push(token);
      }
    }
    const isPhrase = normalize(query).split(" ").length > 1;
    const fields = [e.role, e.description, ...e.tags];
    if (isPhrase && fields.some((f) => containsPhrase(f, query))) {
      score += SCORE_WEIGHTS.fullPhrase;
    }
  }

  return { score, matchedTerms: [...new Set(matched)] };
}

function matchesCompany(e: WorkExperience, company: string): boolean {
  const wanted = compact(company);
  return wanted.length > 0 && compact(e.organization).includes(wanted);
}

type Ranked = {
  ordering: SearchResult<unknown>["ordering"];
  items: { record: WorkExperience; scored: Scored }[];
};

/**
 * Filter, score and order records. Shared by experience and research search.
 * No terms → every (filtered) record, newest first.
 * Terms → only records with a positive score; ties broken by recency, then id.
 */
function rankExperience(
  records: WorkExperience[],
  params: { query?: string; skills?: string[]; company?: string },
): Ranked {
  const hasTerms =
    Boolean(normalize(params.query ?? "")) || (params.skills ?? []).some((s) => normalize(s));
  const company = params.company;
  const filtered = company ? records.filter((e) => matchesCompany(e, company)) : records;
  const items = filtered.map((record) => ({
    record,
    scored: scoreExperience(record, params.query, params.skills),
  }));

  if (!hasTerms) {
    return {
      ordering: "reverse_chronological",
      items: items.sort((a, b) => byRecency(a.record, b.record)),
    };
  }
  return {
    ordering: "relevance",
    items: items
      .filter((s) => s.scored.score > 0)
      .sort((a, b) => b.scored.score - a.scored.score || byRecency(a.record, b.record)),
  };
}

// ---------------------------------------------------------------------------
// Public queries
// ---------------------------------------------------------------------------

export function getProfile(options: QueryOptions = {}): ProfileInfo {
  const { content, baseUrl } = setup(options);
  const { profile, experience, projects } = content;

  const skills = new Map<string, string>();
  for (const tag of [...experience, ...projects].flatMap((r) => r.tags)) {
    const key = compact(tag);
    if (key && !skills.has(key)) skills.set(key, tag);
  }

  return {
    name: profile.name,
    headline: profile.headline,
    titles: [...profile.rotatingTitles],
    tagline: profile.tagline,
    summary: `${profile.about.lead} ${profile.about.highlight} ${profile.about.rest}`,
    currentRoles: [...experience]
      .filter((e) => periodOf(e).isCurrent)
      .sort(byRecency)
      .map((e) => ({ role: e.role, organization: e.organization, experienceId: e.id })),
    education: profile.education.map(({ institution, field, status }) => ({
      institution,
      field,
      status,
    })),
    technicalSkills: [...skills.values()].sort((a, b) => a.localeCompare(b)),
    availability: profile.availability,
    profileLinks: profile.socialLinks.map(({ id, label, url }) => ({ id, label, url })),
    websiteUrl: baseUrl,
  };
}

export function findExperience(
  params: { query?: string; skills?: string[]; company?: string; limit?: number },
  options: QueryOptions = {},
): SearchResult<ExperienceRecord> {
  const { content, baseUrl } = setup(options);
  const limit = clampLimit(params.limit);
  const { ordering, items } = rankExperience(content.experience, params);

  const results = items.slice(0, limit).map(({ record: e, scored }) => ({
    id: e.id,
    organization: e.organization,
    role: e.role,
    category: e.category,
    period: periodOf(e),
    summary: e.description,
    skillsAndTopics: [...e.tags],
    relatedProjectIds: [],
    portfolioUrl: toAbsoluteUrl("/#experience", baseUrl),
    matchedTerms: scored.matchedTerms,
    relevanceScore: scored.score,
  }));

  return { total: items.length, returned: results.length, ordering, results };
}

function toProjectDetails(p: Project, baseUrl: string): ProjectDetails {
  let repositoryUrl: string | null = null;
  try {
    if (new URL(p.url).hostname === "github.com") repositoryUrl = p.url;
  } catch {
    // leave null for malformed URLs
  }
  return {
    id: p.id,
    name: p.name,
    summary: p.description,
    skillsAndTopics: [...p.tags],
    publicUrl: p.url,
    repositoryUrl,
    portfolioUrl: toAbsoluteUrl("/#projects", baseUrl),
    relatedExperienceIds: [],
  };
}

export function getProjectDetails(
  params: { projectId?: string; projectName?: string },
  options: QueryOptions = {},
): ProjectLookup {
  const { content, baseUrl } = setup(options);
  const { projects } = content;
  const notFound = (): ProjectLookup => {
    const wanted = new Set(tokenize(`${params.projectId ?? ""} ${params.projectName ?? ""}`));
    const suggestions = projects
      .filter((p) => tokenize(`${p.id} ${p.name} ${p.tags.join(" ")}`).some((t) => wanted.has(t)))
      .map((p) => p.id);
    return {
      status: "not_found",
      availableProjectIds: projects.map((p) => p.id),
      suggestions,
    };
  };

  if (params.projectId) {
    const id = params.projectId.trim().toLowerCase();
    const hit = projects.find((p) => p.id === id);
    if (hit) return { status: "found", matchedBy: "id", project: toProjectDetails(hit, baseUrl) };
    if (!params.projectName) return notFound();
  }

  const name = params.projectName ?? "";
  if (!compact(name)) return notFound();

  const exact = projects.filter((p) => sameLabel(p.name, name));
  const candidates = exact.length > 0
    ? exact
    : projects.filter((p) => compact(p.name).includes(compact(name)));

  if (candidates.length === 1) {
    return { status: "found", matchedBy: "name", project: toProjectDetails(candidates[0], baseUrl) };
  }
  if (candidates.length > 1) {
    return {
      status: "ambiguous",
      candidates: candidates.map((p) => ({ id: p.id, name: p.name })),
    };
  }
  return notFound();
}

export const RESEARCH_CATEGORIES: readonly ResearchCategory[] = [
  "research_internship",
  "research_engineering",
];

function isResearch(e: WorkExperience): e is WorkExperience & { category: ResearchCategory } {
  return (RESEARCH_CATEGORIES as readonly string[]).includes(e.category);
}

export function getResearch(
  params: { query?: string; topic?: string; type?: ResearchCategory; limit?: number },
  options: QueryOptions = {},
): SearchResult<ResearchRecord> {
  const { content, baseUrl } = setup(options);
  const limit = clampLimit(params.limit);
  const pool = content.experience
    .filter(isResearch)
    .filter((e) => !params.type || e.category === params.type);
  const query = [params.query, params.topic].filter(Boolean).join(" ");
  const { ordering, items } = rankExperience(pool, { query });

  const results = items.slice(0, limit).map(({ record, scored }) => {
    const e = record as WorkExperience & { category: ResearchCategory };
    return {
      id: e.id,
      title: e.role,
      institution: e.organization,
      category: e.category,
      period: periodOf(e),
      summary: e.description,
      skillsAndTopics: [...e.tags],
      publicationStatus: "none_listed" as const,
      publications: [],
      portfolioUrl: toAbsoluteUrl("/#experience", baseUrl),
      matchedTerms: scored.matchedTerms,
      relevanceScore: scored.score,
    };
  });

  return { total: items.length, returned: results.length, ordering, results };
}

/** Returns null when no résumé is published. Never fabricates metadata. */
export function getResume(options: QueryOptions = {}): ResumeInfo | null {
  const { content, baseUrl } = setup(options);
  const resume = content.profile.resume;
  if (!resume) return null;
  return {
    title: resume.title,
    url: toAbsoluteUrl(resume.path, baseUrl),
    format: resume.format,
    mimeType: resume.mimeType,
    language: null,
    lastUpdated: null,
    version: null,
  };
}

export function getContact(options: QueryOptions = {}): ContactInfo {
  const { content, baseUrl } = setup(options);
  const { socialLinks, email } = content.profile;
  const pick = ({ id, label, url }: { id: string; label: string; url: string }) => ({
    id,
    label,
    url,
  });
  return {
    email,
    professionalProfiles: socialLinks.filter((l) => l.professional).map(pick),
    otherProfiles: socialLinks.filter((l) => !l.professional).map(pick),
    websiteUrl: baseUrl,
    note: email
      ? "Contact details as published on the website."
      : "No email address is published on the website; use the listed profiles.",
  };
}
