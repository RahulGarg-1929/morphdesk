import type { Metadata } from "next";
import { ClaimsConsole } from "./claims-console";

export const metadata: Metadata = { title: "Claims intake · MorphDesk" };

export default function ClaimsPage() {
  return <ClaimsConsole />;
}
