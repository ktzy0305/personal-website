// @vitest-environment jsdom
import { StrictMode, type ReactNode } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import PortfolioWebMCPProvider from "./PortfolioWebMCPProvider";
import { outputSchemas } from "@/lib/webmcp/schemas";
import type { PortfolioToolName } from "@/lib/webmcp/tools";

type ToolListItem = {
  name: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
};
type McpB = {
  listTools(): ToolListItem[];
  getTools(): Promise<{ name: string }[]>;
  executeTool(tool: unknown, input: Record<string, unknown>): Promise<string>;
};

const EXPECTED = [
  "find_experience",
  "get_contact",
  "get_profile",
  "get_project_details",
  "get_research",
  "get_resume",
];

const mc = () => (document as unknown as { modelContext: McpB }).modelContext;
const names = () => mc().listTools().map((t) => t.name).sort();

async function call(name: PortfolioToolName, input: Record<string, unknown>) {
  const tool = (await mc().getTools()).find((t) => t.name === name);
  if (!tool) throw new Error(`${name} not registered`);
  return JSON.parse(await mc().executeTool(tool, input)) as {
    isError?: boolean;
    content: { type: string; text: string }[];
    structuredContent?: unknown;
  };
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <PortfolioWebMCPProvider />
    </>
  );
}

beforeAll(() => {
  // jsdom does not define isSecureContext; the WebMCP polyfill requires it.
  Object.defineProperty(globalThis, "isSecureContext", { value: true, configurable: true });
});

afterEach(async () => {
  cleanup();
  await waitFor(() => expect(mc()?.listTools() ?? []).toHaveLength(0));
});

describe("PortfolioWebMCPProvider", () => {
  it("registers all six tools exactly once under StrictMode", async () => {
    render(
      <StrictMode>
        <Layout>
          <p>home</p>
        </Layout>
      </StrictMode>,
    );
    await waitFor(() => expect(names()).toEqual(EXPECTED));
    // Give StrictMode's mount/unmount/remount cycle time to settle.
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(names()).toEqual(EXPECTED);
  });

  it("publishes input schemas, output schemas and read-only annotations", async () => {
    render(<PortfolioWebMCPProvider />);
    await waitFor(() => expect(names()).toEqual(EXPECTED));
    for (const tool of mc().listTools()) {
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema?.type).toBe("object");
      expect(tool.annotations).toMatchObject({
        readOnlyHint: true,
        idempotentHint: true,
        destructiveHint: false,
      });
    }
    const find = mc().listTools().find((t) => t.name === "find_experience");
    expect(Object.keys(find!.inputSchema.properties as object).sort()).toEqual([
      "company",
      "limit",
      "query",
      "skills",
    ]);
  });

  it("executes every tool with results matching the output schema", async () => {
    render(<PortfolioWebMCPProvider />);
    await waitFor(() => expect(names()).toEqual(EXPECTED));

    const calls: [PortfolioToolName, Record<string, unknown>][] = [
      ["get_profile", {}],
      ["find_experience", { skills: ["TypeScript"] }],
      ["get_project_details", { projectName: "VoluNteerUS" }],
      ["get_research", { type: "research_internship" }],
      ["get_resume", {}],
      ["get_contact", {}],
    ];
    for (const [name, input] of calls) {
      const result = await call(name, input);
      expect(result.isError, name).toBeFalsy();
      const parsed = outputSchemas[name].parse(result.structuredContent);
      expect(parsed).toEqual(result.structuredContent);
      expect(parsed).toMatchObject({ success: true });
      // Text content mirrors the structured result for clients without structured output.
      expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
    }

    const resume = await call("get_resume", {});
    expect(resume.structuredContent).toMatchObject({
      data: { url: `${window.location.origin}/docs/kevin_resume.pdf` },
    });
  });

  it("returns domain errors as successful calls with success: false", async () => {
    render(<PortfolioWebMCPProvider />);
    await waitFor(() => expect(names()).toEqual(EXPECTED));
    const result = await call("get_project_details", { projectId: "nope" });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      success: false,
      error: { code: "PROJECT_NOT_FOUND" },
    });
  });

  it("rejects invalid arguments without running the handler", async () => {
    render(<PortfolioWebMCPProvider />);
    await waitFor(() => expect(names()).toEqual(EXPECTED));
    for (const [name, input] of [
      ["find_experience", { limit: 100 }],
      ["find_experience", { query: 42 }],
      ["get_project_details", {}],
      ["get_research", { type: "paper" }],
    ] as const) {
      const outcome = await call(name, input).catch((e: Error) => ({
        isError: true,
        content: [{ type: "text", text: e.message }],
      }));
      expect(outcome.isError, `${name} ${JSON.stringify(input)}`).toBe(true);
      expect(outcome.content[0].text).toMatch(/invalid/i);
    }
  });

  it("keeps tools registered across route transitions", async () => {
    const { rerender } = render(
      <Layout>
        <p>home page</p>
      </Layout>,
    );
    await waitFor(() => expect(names()).toEqual(EXPECTED));
    rerender(
      <Layout>
        <p>blog page</p>
      </Layout>,
    );
    await screen.findByText("blog page");
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(names()).toEqual(EXPECTED);
  });

  it("unregisters every tool on unmount", async () => {
    const { unmount } = render(<PortfolioWebMCPProvider />);
    await waitFor(() => expect(names()).toEqual(EXPECTED));
    unmount();
    await waitFor(() => expect(names()).toEqual([]));
  });
});
