export type LicenseKind = "permissive" | "copyleft" | "unknown";

const PERMISSIVE = new Set([
  "MIT",
  "ISC",
  "0BSD",
  "BSD-2-CLAUSE",
  "BSD-3-CLAUSE",
  "APACHE-2.0",
  "UNLICENSE",
  "CC0-1.0",
]);

const COPYLEFT = new Set([
  "GPL-2.0",
  "GPL-2.0-ONLY",
  "GPL-3.0",
  "GPL-3.0-ONLY",
  "AGPL-3.0",
  "AGPL-3.0-ONLY",
  "LGPL-2.1",
  "LGPL-3.0",
  "MPL-2.0",
  "EUPL-1.2",
  "SSPL-1.0",
]);

export function normalizeLicense(raw: string): string {
  return raw.trim().toUpperCase().replace(/[()]/g, "").replace(/\s+/g, "-");
}

export function splitExpression(expression: string): string[] {
  return expression
    .replace(/[()]/g, " ")
    .split(/\s+(?:OR|AND|WITH)\s+/i)
    .map((part) => normalizeLicense(part))
    .filter((part) => part.length > 0);
}

export function classifyLicense(raw: string | null): LicenseKind {
  if (!raw) return "unknown";
  const parts = splitExpression(raw);
  if (parts.length === 0) return "unknown";
  if (parts.some((part) => COPYLEFT.has(part))) return "copyleft";
  if (parts.every((part) => PERMISSIVE.has(part))) return "permissive";
  return "unknown";
}

export function isDenied(raw: string | null, deny: string[]): boolean {
  if (!raw || deny.length === 0) return false;
  const targets = new Set(deny.map((entry) => normalizeLicense(entry)));
  return splitExpression(raw).some((part) => targets.has(part));
}
