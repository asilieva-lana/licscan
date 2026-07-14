import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { scanDir } from "./scan.ts";
import type { Finding } from "./scan.ts";

export interface Options {
  target: string;
  deny: string[];
  json: boolean;
  maxDepth: number;
}

export interface Summary {
  total: number;
  denied: number;
  unknown: number;
}

export class UsageError extends Error {}

const USAGE = `usage: licscan [dir] [--deny ID]... [--json] [--max-depth N]

  --deny ID        license id to fail on, repeatable or comma separated
  --json           print findings and a summary as JSON
  --max-depth N    directory depth limit (default 4)
  -h, --help       show this text
`;

export function parseArgs(argv: string[]): Options {
  const deny: string[] = [];
  let json = false;
  let maxDepth = 4;
  let target = ".";
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--deny") {
      const value = argv[index + 1];
      if (!value) throw new UsageError("--deny needs a license id");
      const ids = value.split(",").map((item) => item.trim()).filter((item) => item.length > 0);
      deny.push(...ids);
      index += 1;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--max-depth") {
      const value = Number(argv[index + 1]);
      if (!Number.isInteger(value) || value < 0) throw new UsageError("--max-depth needs a whole number");
      maxDepth = value;
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      throw new UsageError("help");
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown flag ${arg}`);
    } else {
      target = arg;
    }
  }
  return { target: resolve(target), deny, json, maxDepth };
}

export function summarize(findings: Finding[]): Summary {
  return {
    total: findings.length,
    denied: findings.filter((finding) => finding.denied).length,
    unknown: findings.filter((finding) => finding.kind === "unknown").length,
  };
}

export function formatText(findings: Finding[]): string {
  const lines = findings.map((finding) => {
    const tag = finding.denied ? "DENY" : "ok  ";
    return `${tag}  ${(finding.license ?? "none").padEnd(12)} ${finding.path}`;
  });
  const summary = summarize(findings);
  lines.push("");
  lines.push(`${summary.total} manifests, ${summary.denied} denied, ${summary.unknown} unknown`);
  return lines.join("\n");
}

export function main(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      if (error.message === "help") {
        process.stdout.write(USAGE);
        return 0;
      }
      process.stderr.write(`licscan: ${error.message}\n${USAGE}`);
      return 2;
    }
    throw error;
  }
  const findings = scanDir(options.target, { deny: options.deny, maxDepth: options.maxDepth });
  if (options.json) {
    process.stdout.write(`${JSON.stringify({ findings, summary: summarize(findings) }, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatText(findings)}\n`);
  }
  return findings.some((finding) => finding.denied) ? 1 : 0;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exitCode = main(process.argv.slice(2));
}
