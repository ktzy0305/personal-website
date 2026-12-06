// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.resetModules();
  vi.doUnmock("@mcp-b/global");
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));

describe("PortfolioWebMCPProvider in unsupported environments", () => {
  it("renders the site normally in an insecure context (no WebMCP)", async () => {
    Object.defineProperty(globalThis, "isSecureContext", { value: false, configurable: true });
    const { default: Provider } = await import("./PortfolioWebMCPProvider");
    render(
      <>
        <p>portfolio content</p>
        <Provider />
      </>,
    );
    await settle();
    expect(screen.getByText("portfolio content")).toBeTruthy();
    expect((document as unknown as { modelContext?: unknown }).modelContext).toBeUndefined();
  });

  it("swallows a failure to load the WebMCP runtime", async () => {
    vi.doMock("@mcp-b/global", () => {
      throw new Error("chunk load failed");
    });
    const { default: Provider } = await import("./PortfolioWebMCPProvider");
    render(
      <>
        <p>still here</p>
        <Provider />
      </>,
    );
    await settle();
    expect(screen.getByText("still here")).toBeTruthy();
  });
});
