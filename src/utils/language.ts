import type { EmailLanguage } from "../models";

export function normalizeEmailLanguage(value: string | null | undefined): EmailLanguage {
  return value === "en" ? "en" : "es";
}
