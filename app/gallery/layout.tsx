import type { Metadata } from "next";

export const metadata: Metadata = { title: "Component gallery · MorphDesk" };

export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
