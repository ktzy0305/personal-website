"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * Exposes the portfolio as WebMCP tools. Mount once in the root layout as a
 * sibling of the page tree (not a wrapper), so the per-execution state updates
 * inside useWebMCP only re-render the null-rendering tools component.
 *
 * The WebMCP runtime (@mcp-b/global) and the tool registrations are loaded
 * lazily after hydration in one code-split chunk, keeping them out of the
 * initial bundle. The runtime is a no-op during SSR and in insecure contexts;
 * if loading fails, the site keeps working without tools.
 */
export default function PortfolioWebMCPProvider() {
  const [Tools, setTools] = useState<ComponentType | null>(null);

  useEffect(() => {
    let active = true;
    // The runtime must install document.modelContext before tools register.
    import("@mcp-b/global")
      .then(() => import("./PortfolioWebMCPTools"))
      .then((mod) => {
        if (active) setTools(() => mod.default);
      })
      .catch(() => {
        // WebMCP unavailable: progressive enhancement, nothing to do.
      });
    return () => {
      active = false;
    };
  }, []);

  return Tools ? <Tools /> : null;
}
