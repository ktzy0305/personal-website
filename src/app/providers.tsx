"use client";

import { ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import PortfolioWebMCPProvider from "@/components/webmcp/PortfolioWebMCPProvider";

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
      <PortfolioWebMCPProvider />
    </ThemeProvider>
  );
}
