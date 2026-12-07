import type { Metadata } from "next";

export const metadata: Metadata = { title: "Baseline dashboard · MorphDesk" };

export default function BaselineLayout({ children }: { children: React.ReactNode }) {
  return children;
}
