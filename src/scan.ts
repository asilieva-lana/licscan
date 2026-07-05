import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { classifyLicense, isDenied } from "./licenses.ts";
import type { LicenseKind } from "./licenses.ts";

export interface Finding {
  path: string;
  package: string;
  license: string | null;
  kind: LicenseKind;
  denied: boolean;
}

export interface ScanOptions {
  deny: string[];
  maxDepth: number;
}

export interface ManifestFields {
  name: string | null;
  license: string | null;
}

const JSON_MANIFESTS = new Set(["package.json", "composer.json", "bower.json"]);
const TOML_MANIFESTS = new Set(["Cargo.toml", "pyproject.toml"]);
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "target", "vendor", "coverage"]);

export function isManifest(fileName: string): boolean {
  return JSON_MANIFESTS.has(fileName) || TOML_MANIFESTS.has(fileName);
}

function fromJson(text: string): ManifestFields {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { name: null, license: null };
  }
  const name = typeof data.name === "string" ? data.name : null;
  if (typeof data.license === "string") return { name, license: data.license };
  const license = data.license;
  if (license && typeof license === "object" && !Array.isArray(license)) {
    const type = (license as Record<string, unknown>).type;
    if (typeof type === "string") return { name, license: type };
  }
  if (Array.isArray(data.licenses)) {
    const parts = data.licenses
      .map((entry) => {
        if (typeof entry === "string") return entry;
        if (entry && typeof entry === "object") {
          const type = (entry as Record<string, unknown>).type;
          if (typeof type === "string") return type;
        }
        return null;
      })
      .filter((entry): entry is string => entry !== null);
    if (parts.length > 0) return { name, license: parts.join(" OR ") };
  }
  return { name, license: null };
}

function fromToml(text: string): ManifestFields {
  const nameMatch = text.match(/^\s*name\s*=\s*"([^"]+)"/m);
  const licenseMatch = text.match(/^\s*license\s*=\s*"([^"]+)"/m);
  return {
    name: nameMatch ? nameMatch[1] : null,
    license: licenseMatch ? licenseMatch[1] : null,
  };
}

export function readManifest(fileName: string, text: string): ManifestFields {
  return JSON_MANIFESTS.has(fileName) ? fromJson(text) : fromToml(text);
}

export function scanDir(root: string, options: ScanOptions): Finding[] {
  const findings: Finding[] = [];
  const walk = (dir: string, depth: number): void => {
    if (depth > options.maxDepth) return;
    let entries: string[];
    try {
      entries = readdirSync(dir).sort();
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry);
      let info: ReturnType<typeof statSync>;
      try {
        info = statSync(full);
      } catch {
        continue;
      }
      if (info.isDirectory()) {
        if (SKIP_DIRS.has(entry) || entry.startsWith(".")) continue;
        walk(full, depth + 1);
        continue;
      }
      if (!info.isFile() || !isManifest(entry)) continue;
      let text = "";
      try {
        text = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      const fields = readManifest(entry, text);
      findings.push({
        path: full,
        package: fields.name ?? "(unnamed)",
        license: fields.license,
        kind: classifyLicense(fields.license),
        denied: isDenied(fields.license, options.deny),
      });
    }
  };
  walk(root, 0);
  findings.sort((left, right) => left.path.localeCompare(right.path));
  return findings;
}
