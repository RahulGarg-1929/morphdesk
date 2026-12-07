"use client";

import { Console } from "../console";
import { CLAIMS_DOMAIN } from "@/domains/claims-intake/domain";

/** The same console as "/", given a different domain. */
export function ClaimsConsole() {
  return <Console domain={CLAIMS_DOMAIN} />;
}
