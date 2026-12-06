import { loadModuleData } from "@/lib/dataLoader";
import { buildLlmsTxt } from "@/lib/portfolio/llms";
import { getSortedPostsData } from "@/lib/posts";

// Generated once at build time from data/, posts/ and data/modules.json.
export const dynamic = "force-static";

export function GET() {
  const body = buildLlmsTxt({
    posts: getSortedPostsData().map(({ id, title, description, date }) => ({
      id,
      title,
      description,
      date,
    })),
    notes: loadModuleData().map(({ id, code, name, description }) => ({
      id,
      title: `${code} ${name}`,
      description,
    })),
  });
  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
