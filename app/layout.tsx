import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { THEME_SCRIPT } from "@/ui/theme";
import { LiveRegion } from "@/renderer/LiveRegion";

export const metadata: Metadata = {
  title: "MorphDesk",
  description:
    "An interface that rebuilds its structure around what you are trying to do and what you need.",
};

// Explicit prop type: Next's generated LayoutProps only exists after a build, so a clean CI checkout would fail typecheck.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT may set data-theme before React hydrates.
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {/* Mounted once for the whole app, outside anything a morph replaces. */}
        <LiveRegion />
        {children}
      </body>
    </html>
  );
}
