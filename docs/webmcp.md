# WebMCP tools

The site registers six read-only [WebMCP](https://github.com/webmachinelearning/webmcp) tools.
Browser-based AI agents can call them to get structured facts about my profile, experience,
projects, research, résumé and contact channels, so they don't have to scrape the pages.

> **Registering tools does not make this site a remote MCP server.** The tools exist only inside
> a browser tab that has the site open. An agent can use them only if it runs in that tab, through
> a WebMCP-capable browser, the MCP-B extension, or a client connected through
> `@mcp-b/global`'s tab transport. Some agents will not discover them at all.

## Architecture

```
data/*.json                     single source of truth (pages and tools both read it)
  └─ src/lib/portfolio/
       content.ts               typed imports of the JSON
       text.ts                  normalize / tokenize / date ranking
       queries.ts               pure query functions (no React, no WebMCP)
  └─ src/lib/webmcp/
       schemas.ts               Zod input schemas, Zod → JSON Schema output schemas
       tools.ts                 six tool definitions + handlers + error formatting
  └─ src/components/webmcp/
       PortfolioWebMCPProvider  mounted once in src/app/providers.tsx; lazy-loads ↓
       PortfolioWebMCPTools     six useWebMCP() calls; renders null
```

- **Registration.** `PortfolioWebMCPProvider` sits beside the page tree in the root layout, so it
  stays mounted on every route. After hydration it loads `@mcp-b/global` (which installs
  `document.modelContext`) and then `PortfolioWebMCPTools`, in a separate code-split chunk.
  `useWebMCP` handles registration and cleanup through an `AbortSignal`. This works under
  StrictMode, HMR and unmounts. It re-registers a tool only when the tool's serialized
  descriptor changes. All descriptors here are module-level constants, so they never change.
- **Re-renders.** `useWebMCP` updates its own state on each call. Because the tools component
  renders `null` and has no children, a tool call never re-renders the page.
- **Results.** A tool returns `{ success: true, data }` or
  `{ success: false, error: { code, message, suggestions? } }` as MCP `structuredContent`, with
  the same JSON mirrored as text. `success: false` is an expected outcome such as "not found",
  not a failure. Input that fails validation, and real exceptions, come back as MCP
  `isError: true`. Validation messages are passed through; other errors are replaced with a
  generic message, so no stack traces leak.
- **Allowlisting.** Each query copies named fields into a new object. A field added to the JSON is
  not exposed until a query includes it. Image fields, for example, are never returned.

## Dependencies

| Package | Purpose |
| --- | --- |
| `@mcp-b/react-webmcp` 7 | `useWebMCP` hook: registration lifecycle, Zod input validation, MCP output formatting |
| `@mcp-b/global` 7 | WebMCP runtime/polyfill for `document.modelContext` plus the MCP-B bridge (`outputSchema`, structured results) |
| `zod` 4 | Input/output schemas. The MCP SDK already depends on it, so the bundle carries no extra copy |
| `vitest`, `jsdom`, `@testing-library/*` (dev) | Unit and integration tests |

## Tools

All tools are annotated `readOnlyHint: true`, `idempotentHint: true`, `destructiveHint: false`
and `openWorldHint: false`. Inputs reject unknown keys. Strings are trimmed and length-bounded.

| Tool | Input | `data` on success |
| --- | --- | --- |
| `get_profile` | none | `name, headline, titles[], tagline, summary, currentRoles[], education[], technicalSkills[], availability, profileLinks[], websiteUrl` |
| `find_experience` | `query?` (≤200), `skills?` (≤10 × ≤60), `company?` (≤100), `limit?` (1–20, default 5) | `total, returned, ordering, results[]` with `id, organization, role, category, period, summary, skillsAndTopics, relatedProjectIds, portfolioUrl, matchedTerms, relevanceScore` |
| `get_project_details` | `projectId?` and/or `projectName?` (at least one) | `matchedBy, id, name, summary, skillsAndTopics, publicUrl, repositoryUrl \| null, portfolioUrl, relatedExperienceIds`. Errors: `PROJECT_NOT_FOUND`, `AMBIGUOUS_PROJECT` (`suggestions` = IDs) |
| `get_research` | `query?`, `topic?`, `type?` (`research_internship` \| `research_engineering`), `limit?` | like `find_experience`, plus `title, institution, publicationStatus` (`listed` \| `none_listed`) and `publications[]` |
| `get_resume` | none | `title, url` (absolute), `format, mimeType, language, lastUpdated, version` (unrecorded fields are `null`). Error: `RESUME_UNAVAILABLE` |
| `get_contact` | none | `email \| null, professionalProfiles[], otherProfiles[], websiteUrl, note` |

### Search behaviour (`find_experience`, `get_research`)

Ranking is additive keyword scoring. It is deterministic and uses no embeddings or LLMs.
`relevanceScore` counts keyword-match points and is not a probability. The weights are in
`SCORE_WEIGHTS` in `queries.ts`:

- `skills` entries: an exact tag match (ignoring case and punctuation, so `vue.js` matches `VueJS`)
  scores +10. A phrase in the role or description scores +4.
- `query` tokens: each match scores +5 in a tag, +3 in the role, +3 in the organization and +1 in
  the description. A multi-word query that appears verbatim scores +4 more.
- `company` filters results and does not add to the score. It matches by substring after removing
  punctuation and spaces, so `astar` matches `A*STAR`.
- With no terms, all records are returned newest first. With terms, only records that score above
  0 are returned. Ties go to the more recent record, then to the lower ID.

### Example

```js
const tools = await document.modelContext.getTools();
const tool = tools.find((t) => t.name === "find_experience");
JSON.parse(await document.modelContext.executeTool(tool, { skills: ["TypeScript"], limit: 1 }));
// → { content: [{ type: "text", text: "…" }],
//     structuredContent: { success: true, data: { total: 1, returned: 1, ordering: "relevance",
//       results: [{ id: "nus-computing-research-engineer", role: "Research Engineer",
//                   matchedTerms: ["TypeScript"], relevanceScore: 10, … }] } } }
```

## Browser support

- The page must be a **secure context** (HTTPS, or `localhost`). Over plain HTTP the runtime stays
  inactive and the site works as normal without tools.
- The polyfill needs `Promise.withResolvers`, `AbortSignal.any`, `URL.parse` and
  `String.prototype.toWellFormed`, so roughly Chrome/Edge 128+, Firefox 126+ or Safari 18+.
  Older browsers get no tools and no errors.
- Where the browser has native `document.modelContext`, `@mcp-b/global` wraps it. Native WebMCP
  does not advertise `outputSchema`; the MCP-B bridge does.

## Testing

```bash
npm test          # Vitest: query functions, schemas, tool contracts, React integration (jsdom)
npm run lint
npm run build
```

The integration tests in `src/components/webmcp/*.test.tsx` load the real `@mcp-b/global` runtime
in jsdom. They cover discovery through `listTools()`, execution through `executeTool()`,
StrictMode, route changes, unmounting, and unsupported environments.

**Manual check in a browser:** run `npm run build && npm start` and open `http://localhost:3000`.
Then, in the DevTools console:

```js
document.modelContext.listTools().map((t) => t.name);
const [t] = (await document.modelContext.getTools()).filter((t) => t.name === "get_resume");
JSON.parse(await document.modelContext.executeTool(t, {}));
```

You can also install the MCP-B browser extension and call the tools from its UI.

## Updating content

- Experience: edit `data/experience.json`. Every entry needs a stable `id`. Set `category` to
  `industry`, `research_internship` or `research_engineering`. Only the two research categories
  appear in `get_research`.
- Projects: edit `data/projects.json`, with a stable `id`.
- Profile, links, résumé and email: edit `data/profile.json`. Setting `"resume": null` makes
  `get_resume` return `RESUME_UNAVAILABLE`. Setting `email` publishes it through `get_contact`.
  Only do that for an address you want public.
- Once an `id` is published, keep it unchanged; agents may have cached it.

## Adding a tool

1. Add a pure query function to `src/lib/portfolio/queries.ts` and test it.
2. Add Zod input and output schemas to `src/lib/webmcp/schemas.ts`, and register the output
   schema in `outputSchemas`.
3. Add a definition to `src/lib/webmcp/tools.ts` with a snake_case name and an explicit
   description, then append it to `portfolioTools`.
4. Add one more explicit `usePortfolioTool(...)` line to `PortfolioWebMCPTools.tsx`. Hooks must
   not be called in a loop.
5. Update `EXPECTED` in the integration test and the table above.

## Limitations

- The content is only what the site publishes. Experience entries have one description each, with
  no separate responsibilities, achievements or metrics. Projects have no architecture, status or
  metrics fields. Links between experience and projects are not recorded, so `related*Ids` are
  empty.
- No email is published, so `get_contact.email` is `null`.
- The résumé's language, date and version are not recorded, so those fields are `null`.
- Matching is keyword-based. Synonyms such as "ML" for "machine learning" do not match unless
  both words appear.
- The WebMCP runtime and schemas (~166 KB gzipped) load after hydration. Tools appear shortly
  after the page becomes interactive, not on first paint.
