import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MorphDesk",
  description:
    "An interface that rebuilds its structure around what you are trying to do and what you need.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
