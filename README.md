# Kevin's Personal Website

Welcome to my website!
[View the site!](http://kevintoh.cc)

## WebMCP

The site exposes read-only [WebMCP](https://github.com/webmachinelearning/webmcp) tools (`get_profile`, `find_experience`, `get_project_details`, `get_research`, `get_resume`, `get_contact`) for browser-based AI agents. See [docs/webmcp.md](docs/webmcp.md).

```bash
npm test   # unit + integration tests
```

## llms.txt

[`/llms.txt`](https://www.kevintoh.cc/llms.txt) ([spec](https://llmstxt.org)) is generated at build time by `src/app/llms.txt/route.ts` from `data/*.json`, `posts/` and `data/modules.json` via `buildLlmsTxt()` in `src/lib/portfolio/llms.ts`. Edit the data, not the output.
