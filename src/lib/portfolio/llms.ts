/**
 * Builds /llms.txt (https://llmstxt.org) from the same portfolio content the
 * pages and WebMCP tools use. Pure: callers pass in posts/notes metadata and
 * the registered WebMCP tool names.
 */
import { portfolioContent, type PortfolioContent } from "./content";
import { getContact, getProfile, getResume, resolveBaseUrl, toAbsoluteUrl } from "./queries";
import { RESEARCH_CATEGORIES, type ExperienceCategory } from "@/types/workexperience";

export type LinkedEntry = { id: string; title: string; description?: string; date?: string };

export type LlmsTxtInput = {
  content?: PortfolioContent;
  posts?: LinkedEntry[];
  notes?: LinkedEntry[];
  /** Names of the WebMCP tools to advertise; the sentence is omitted when empty. */
  toolNames?: readonly string[];
};

/** Collapse whitespace/newlines so each entry stays on one Markdown line. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
/** Keep link text from breaking Markdown link syntax. */
const linkText = (s: string) => oneLine(s).replace(/[[\]]/g, "");

/** Research roles get a label ("research_internship" → "research internship"); industry roles none. */
const categoryLabel = (c: ExperienceCategory) =>
  (RESEARCH_CATEGORIES as readonly string[]).includes(c) ? c.replace(/_/g, " ") : undefined;

export function buildLlmsTxt(input: LlmsTxtInput = {}): string {
  const content = input.content ?? portfolioContent;
  const baseUrl = resolveBaseUrl(content.profile.siteUrl);
  const options = { content, baseUrl };
  const profile = getProfile(options);
  const contact = getContact(options);
  const resume = getResume(options);
  const url = (path: string) => toAbsoluteUrl(path, baseUrl);

  const lines: string[] = [];
  const section = (title: string, items: string[]) => {
    if (items.length) lines.push("", `## ${title}`, "", ...items);
  };

  lines.push(`# ${profile.name}`, "", `> ${oneLine(`${profile.headline}. ${profile.tagline}`)}`, "");
  lines.push(oneLine(profile.summary));

  const facts = [
    ...profile.currentRoles.map((r) => `- Current role: ${r.role}, ${r.organization}`),
    ...profile.education.map((e) => `- Education: ${e.field}, ${e.institution} (${e.status})`),
    profile.technicalSkills.length ? `- Skills and topics: ${profile.technicalSkills.join(", ")}` : "",
  ].filter(Boolean);
  if (facts.length) lines.push("", ...facts);

  if (input.toolNames?.length) {
    lines.push(
      "",
      "Structured data is also available to in-browser AI agents as read-only WebMCP tools " +
        `(${input.toolNames.join(", ")}) when ${baseUrl} is open in a WebMCP-capable browser.`,
    );
  }

  section(
    "Experience",
    content.experience.map((e) => {
      const label = categoryLabel(e.category);
      return (
        `- [${linkText(`${e.role}, ${e.organization}`)}](${url("/#experience")}): ` +
        `${e.start} – ${e.end}${label ? ` (${label})` : ""}. ${oneLine(e.description)}` +
        (e.tags.length ? ` Skills: ${e.tags.join(", ")}.` : "")
      );
    }),
  );

  section(
    "Projects",
    content.projects.map(
      (p) =>
        `- [${linkText(p.name)}](${p.url}): ${oneLine(p.description)}` +
        (p.tags.length ? ` Technologies: ${p.tags.join(", ")}.` : ""),
    ),
  );

  const entries = (base: string, items: LinkedEntry[] = []) =>
    items.map(
      (i) =>
        `- [${linkText(i.title)}](${url(`${base}/${encodeURIComponent(i.id)}`)})` +
        (i.description || i.date
          ? `: ${oneLine([i.description, i.date && `(${i.date})`].filter(Boolean).join(" "))}`
          : ""),
    );
  section("Blog", entries("/blog", input.posts));
  section("Notes", entries("/notes", input.notes));

  section("Résumé and contact", [
    ...(resume ? [`- [${linkText(resume.title)} (${resume.format})](${resume.url})`] : []),
    ...(contact.email ? [`- Email: ${contact.email}`] : []),
    ...contact.professionalProfiles.map((p) => `- [${linkText(p.label)}](${p.url})`),
  ]);

  section(
    "Optional",
    contact.otherProfiles.map((p) => `- [${linkText(p.label)}](${p.url})`),
  );

  return lines.join("\n") + "\n";
}
