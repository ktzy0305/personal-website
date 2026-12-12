import { describe, expect, it } from "vitest";
import { portfolioContent, type PortfolioContent } from "./content";
import {
  clampLimit,
  findExperience,
  getContact,
  getProfile,
  getProjectDetails,
  getResearch,
  getResume,
  resolveBaseUrl,
} from "./queries";
import { compact, dateRank, normalize, tokenize } from "./text";

const BASE = "https://portfolio.example";
const opts = { baseUrl: BASE };
const ids = (r: { results: { id: string }[] }) => r.results.map((x) => x.id);

describe("text helpers", () => {
  it("normalizes case, punctuation and whitespace", () => {
    expect(normalize("  Node.JS,   React-Native ")).toBe("node js react native");
    expect(compact("Vue.js")).toBe(compact("VueJS"));
    expect(normalize("C++ / C#")).toBe("c++ c#");
  });

  it("tokenizes with stopwords removed and plurals stemmed", () => {
    expect(tokenize("Experience with AI agents and the LLMs")).toEqual(["ai", "agent", "llm"]);
  });

  it("ranks month-year dates and Present", () => {
    expect(dateRank("April 2026")).toBeGreaterThan(dateRank("March 2026"));
    expect(dateRank("Jun 2023")).toBeGreaterThan(dateRank("Feb 2023"));
    expect(dateRank("Present")).toBeGreaterThan(dateRank("Dec 2999"));
  });
});

describe("getProfile", () => {
  it("returns the published profile", () => {
    const profile = getProfile(opts);
    expect(profile.name).toBe("Kevin Toh");
    expect(profile.headline).toBe("AI Engineer");
    expect(profile.currentRoles).toEqual([
      {
        role: "Associate Software Engineer",
        organization: "Razer Inc.",
        experienceId: "razer-associate-software-engineer",
      },
    ]);
    expect(profile.education[0].institution).toContain("National University of Singapore");
    expect(profile.websiteUrl).toBe(BASE);
  });

  it("aggregates skills from experience and project tags, deduplicated and sorted", () => {
    const { technicalSkills } = getProfile(opts);
    expect(technicalSkills).toContain("TypeScript");
    expect(technicalSkills).toContain("MongoDB");
    expect(new Set(technicalSkills.map(compact)).size).toBe(technicalSkills.length);
    expect([...technicalSkills].sort((a, b) => a.localeCompare(b))).toEqual(technicalSkills);
  });
});

describe("findExperience", () => {
  it("returns all roles newest first when no filters are given", () => {
    const r = findExperience({}, opts);
    expect(r.ordering).toBe("reverse_chronological");
    expect(r.total).toBe(5);
    expect(ids(r)).toEqual([
      "razer-associate-software-engineer",
      "aisg-associate-ai-engineer",
      "astar-llm-research-intern",
      "nus-computing-research-engineer",
      "csit-software-engineer-intern",
    ]);
  });

  it("treats a whitespace-only query as no filter", () => {
    expect(ids(findExperience({ query: "   " }, opts))).toEqual(ids(findExperience({}, opts)));
  });

  it("matches exact skills, ignoring punctuation", () => {
    const ts = findExperience({ skills: ["TypeScript"] }, opts);
    expect(ids(ts)).toEqual(["nus-computing-research-engineer"]);
    expect(ts.results[0].matchedTerms).toEqual(["TypeScript"]);

    expect(ids(findExperience({ skills: ["vue.js"] }, opts))).toEqual([
      "csit-software-engineer-intern",
    ]);
  });

  it("ranks exact skill-tag matches above description-only mentions", () => {
    // "React Native" is a tag on the NUS role only.
    const r = findExperience({ skills: ["React Native"], query: "firebase" }, opts);
    expect(r.results[0].id).toBe("nus-computing-research-engineer");
  });

  it("supports multiple keywords, ranking stronger matches first", () => {
    const r = findExperience({ query: "LangGraph Firebase" }, opts);
    expect(ids(r)).toEqual(["astar-llm-research-intern", "nus-computing-research-engineer"]);
    expect(r.results[0].relevanceScore).toBeGreaterThan(r.results[1].relevanceScore);
  });

  it("is case-insensitive", () => {
    expect(findExperience({ query: "TYPESCRIPT" }, opts)).toEqual(
      findExperience({ query: "typescript" }, opts),
    );
  });

  it("applies the organization filter", () => {
    expect(ids(findExperience({ company: "a*star" }, opts))).toEqual(["astar-llm-research-intern"]);
    expect(ids(findExperience({ company: "astar" }, opts))).toEqual(["astar-llm-research-intern"]);
    expect(findExperience({ company: "Razer", query: "typescript" }, opts).total).toBe(0);
  });

  it("produces deterministic rankings with ties broken by recency", () => {
    const first = findExperience({ query: "AI" }, opts);
    expect(ids(first)).toEqual(["aisg-associate-ai-engineer", "razer-associate-software-engineer"]);
    for (let i = 0; i < 5; i++) expect(findExperience({ query: "AI" }, opts)).toEqual(first);
  });

  it("returns an empty result set when nothing matches", () => {
    expect(findExperience({ query: "quantum chromodynamics" }, opts)).toEqual({
      total: 0,
      returned: 0,
      ordering: "relevance",
      results: [],
    });
    expect(findExperience({ company: "Nonexistent Corp" }, opts).results).toEqual([]);
  });

  it("clamps invalid limits", () => {
    expect(findExperience({ limit: 2 }, opts).returned).toBe(2);
    expect(findExperience({ limit: 0 }, opts).returned).toBe(1);
    expect(findExperience({ limit: 999 }, opts).returned).toBe(5);
    expect(clampLimit(Number.NaN)).toBe(5);
    expect(clampLimit(2.7)).toBe(2);
    expect(clampLimit(500)).toBe(20);
    expect(clampLimit("3")).toBe(5);
  });

  it("reports total matches independently of the limit", () => {
    const r = findExperience({ limit: 1 }, opts);
    expect(r.total).toBe(5);
    expect(r.returned).toBe(1);
  });
});

describe("getProjectDetails", () => {
  it("finds a project by ID", () => {
    const r = getProjectDetails({ projectId: "volunteerus" }, opts);
    expect(r.status).toBe("found");
    if (r.status !== "found") return;
    expect(r.matchedBy).toBe("id");
    expect(r.project.name).toBe("VoluNteerUS");
    expect(r.project.repositoryUrl).toBeNull();
    expect(r.project.portfolioUrl).toBe(`${BASE}/#projects`);
  });

  it("finds a project by normalized name", () => {
    const r = getProjectDetails({ projectName: "back to goal" }, opts);
    expect(r.status === "found" && r.project.id).toBe("backtogoal");
    expect(r.status === "found" && r.project.repositoryUrl).toBe(
      "https://github.com/ktzy0305/BackToGoal",
    );
    const upper = getProjectDetails({ projectName: "GASTRONOME" }, opts);
    expect(upper.status === "found" && upper.matchedBy).toBe("name");
  });

  it("falls back to name when the ID is unknown", () => {
    const r = getProjectDetails({ projectId: "old-id", projectName: "Gastronome" }, opts);
    expect(r.status === "found" && r.project.id).toBe("gastronome");
  });

  it("returns candidates for ambiguous names instead of picking one", () => {
    const base = portfolioContent.projects[2];
    const content: PortfolioContent = {
      ...portfolioContent,
      projects: [
        { ...base, id: "gastronome-web", name: "Gastronome Web" },
        { ...base, id: "gastronome-mobile", name: "Gastronome Mobile" },
      ],
    };
    const r = getProjectDetails({ projectName: "gastronome" }, { ...opts, content });
    expect(r).toEqual({
      status: "ambiguous",
      candidates: [
        { id: "gastronome-web", name: "Gastronome Web" },
        { id: "gastronome-mobile", name: "Gastronome Mobile" },
      ],
    });
  });

  it("returns not_found with available IDs", () => {
    const r = getProjectDetails({ projectId: "does-not-exist" }, opts);
    expect(r.status).toBe("not_found");
    if (r.status !== "not_found") return;
    expect(r.availableProjectIds).toEqual(["burnout-support-bot", "volunteerus", "gastronome", "backtogoal"]);
  });

  it("suggests related projects on a near miss", () => {
    const r = getProjectDetails({ projectName: "support chatbot" }, opts);
    expect(r.status === "not_found" && r.suggestions).toEqual(["burnout-support-bot"]);
  });
});

describe("getResearch", () => {
  it("returns all research roles newest first without filters", () => {
    const r = getResearch({}, opts);
    expect(r.ordering).toBe("reverse_chronological");
    expect(ids(r)).toEqual(["astar-llm-research-intern", "nus-computing-research-engineer"]);
    expect(r.results.every((x) => x.publicationStatus === "none_listed")).toBe(true);
    expect(r.results.every((x) => x.publications.length === 0)).toBe(true);
  });

  it("filters by type", () => {
    expect(ids(getResearch({ type: "research_engineering" }, opts))).toEqual([
      "nus-computing-research-engineer",
    ]);
  });

  it("filters by topic and query", () => {
    expect(ids(getResearch({ topic: "LLM" }, opts))).toEqual(["astar-llm-research-intern"]);
    expect(ids(getResearch({ query: "react native" }, opts))).toEqual([
      "nus-computing-research-engineer",
    ]);
    expect(getResearch({ query: "blockchain" }, opts).total).toBe(0);
  });

  it("never returns industry roles", () => {
    expect(getResearch({ query: "Razer" }, opts).total).toBe(0);
  });
});

describe("getResume", () => {
  it("resolves the résumé path against the runtime origin", () => {
    expect(getResume(opts)?.url).toBe(`${BASE}/docs/kevin_resume.pdf`);
  });

  it("falls back to the configured site URL", () => {
    expect(getResume()?.url).toBe("https://www.kevintoh.cc/docs/kevin_resume.pdf");
    expect(getResume({ baseUrl: "javascript:alert(1)" })?.url).toBe(
      "https://www.kevintoh.cc/docs/kevin_resume.pdf",
    );
  });

  it("does not fabricate metadata", () => {
    const r = getResume(opts);
    expect(r).toMatchObject({ format: "PDF", language: null, lastUpdated: null, version: null });
  });

  it("returns null when no résumé is published", () => {
    const content = { ...portfolioContent, profile: { ...portfolioContent.profile, resume: null } };
    expect(getResume({ content })).toBeNull();
  });
});

describe("getContact", () => {
  it("separates professional and other profiles and reports no email", () => {
    const c = getContact(opts);
    expect(c.email).toBeNull();
    expect(c.professionalProfiles.map((p) => p.id)).toEqual(["github", "linkedin"]);
    expect(c.otherProfiles.map((p) => p.id)).toEqual(["instagram"]);
    expect(c.note).toMatch(/No email/);
  });
});

describe("missing optional data", () => {
  const content: PortfolioContent = {
    profile: { ...portfolioContent.profile, socialLinks: [], resume: null, email: null, education: [] },
    experience: portfolioContent.experience.map((e) => ({ ...e, end: e.end === "Present" ? "May 2026" : e.end, tags: [] })),
    projects: [],
  };

  it("degrades to empty values rather than failing", () => {
    const profile = getProfile({ content });
    expect(profile.currentRoles).toEqual([]);
    expect(profile.education).toEqual([]);
    expect(profile.technicalSkills).toEqual([]);
    expect(profile.profileLinks).toEqual([]);
    expect(getContact({ content }).professionalProfiles).toEqual([]);
    expect(getProjectDetails({ projectId: "volunteerus" }, { content })).toEqual({
      status: "not_found",
      availableProjectIds: [],
      suggestions: [],
    });
  });

  it("rejects configurations with no valid base URL", () => {
    expect(() => resolveBaseUrl("not a url")).toThrow();
  });
});

describe("data-driven links and publications", () => {
  const research = portfolioContent.experience.find((e) => e.id === "astar-llm-research-intern")!;
  const content: PortfolioContent = {
    ...portfolioContent,
    experience: portfolioContent.experience.map((e) =>
      e.id === research.id
        ? {
            ...e,
            projectIds: ["volunteerus"],
            publications: [{ title: "A Paper", url: "https://example.org/paper" }],
          }
        : e,
    ),
  };

  it("lists publications and reports them as listed", () => {
    const hit = getResearch({}, { content, baseUrl: BASE }).results.find((r) => r.id === research.id);
    expect(hit?.publicationStatus).toBe("listed");
    expect(hit?.publications).toEqual([{ title: "A Paper", url: "https://example.org/paper" }]);
  });

  it("links experience to projects and derives the reverse link", () => {
    const exp = findExperience({ company: research.organization }, { content, baseUrl: BASE });
    expect(exp.results.find((r) => r.id === research.id)?.relatedProjectIds).toEqual(["volunteerus"]);
    const project = getProjectDetails({ projectId: "volunteerus" }, { content, baseUrl: BASE });
    expect(project.status === "found" && project.project.relatedExperienceIds).toEqual([research.id]);
  });
});
