import { describe, expect, it } from "vitest";
import { portfolioContent } from "./content";
import { buildLlmsTxt } from "./llms";

const posts = [{ id: "intro-to-langgraph", title: "Intro to [LangGraph]", description: "A\nprimer", date: "2024-05-01" }];
const notes = [{ id: "cs2103", title: "CS2103/T Software Engineering" }];

describe("buildLlmsTxt", () => {
  const txt = buildLlmsTxt({ posts, notes });

  it("follows the llms.txt layout: H1, blockquote summary, H2 link sections", () => {
    const lines = txt.split("\n");
    expect(lines[0]).toBe("# Kevin Toh");
    expect(lines[2]).toMatch(/^> AI Engineer\. /);
    for (const h of ["Experience", "Projects", "Blog", "Notes", "Résumé and contact", "Optional"]) {
      expect(txt).toContain(`\n## ${h}\n`);
    }
    expect(txt.endsWith("\n")).toBe(true);
  });

  it("lists every experience entry and project from the shared data", () => {
    for (const e of portfolioContent.experience) expect(txt).toContain(`${e.role}, ${e.organization}`);
    for (const p of portfolioContent.projects) expect(txt).toContain(`](${p.url})`);
    expect(txt).toContain("(research internship)");
  });

  it("links pages with absolute URLs on the live host", () => {
    expect(txt).toContain("](https://www.kevintoh.cc/blog/intro-to-langgraph): A primer (2024-05-01)");
    expect(txt).toContain("](https://www.kevintoh.cc/notes/cs2103)");
    expect(txt).toContain("](https://www.kevintoh.cc/docs/kevin_resume.pdf)");
  });

  it("sanitizes link text and keeps entries on one line", () => {
    expect(txt).toContain("- [Intro to LangGraph](");
    expect(txt).not.toMatch(/\]\([^)]*\n/);
  });

  it("puts non-professional profiles under Optional and omits internal fields", () => {
    expect(txt.split("## Optional")[1]).toContain("Instagram");
    expect(txt).not.toMatch(/imageUrl|\/images\//);
  });

  it("advertises exactly the tool names it is given, and nothing when none are", () => {
    const withTools = buildLlmsTxt({ toolNames: ["get_profile", "get_contact"] });
    expect(withTools).toContain("WebMCP tools (get_profile, get_contact) when https://www.kevintoh.cc");
    expect(txt).not.toContain("WebMCP tools");
  });

  it("omits sections with no entries", () => {
    const bare = buildLlmsTxt({
      content: { ...portfolioContent, projects: [], profile: { ...portfolioContent.profile, resume: null, socialLinks: [] } },
    });
    expect(bare).not.toContain("## Projects");
    expect(bare).not.toContain("## Blog");
    expect(bare).not.toContain("## Résumé and contact");
  });
});
