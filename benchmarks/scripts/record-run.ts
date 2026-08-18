import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { mkdirSync } from "node:fs";
import type { BenchmarkResult } from "../../analysis/schema.ts";

const usage = "Usage: pnpm record-run <result.json> [normalised-result.json]";
const input = process.argv[2];
const output = process.argv[3];

if (!input || process.argv.includes("--help")) {
  console.log(usage);
  console.log("Validates an existing manual or adapter-produced benchmark result. Pass an optional output path to write normalized JSON.");
  process.exit(input ? 0 : 1);
}

if (!existsSync(input)) {
  console.error(`Result file not found: ${input}`);
  console.error("Create one from the JSON shape in README.md or docs/methodology.md, then rerun this command.");
  process.exit(1);
}

let value: unknown;
try {
  value = JSON.parse(readFileSync(input, "utf8"));
} catch (error) {
  console.error(`Invalid JSON in ${input}: ${(error as Error).message}`);
  process.exit(1);
}

function isRecord(candidate: unknown): candidate is Record<string, unknown> {
  return typeof candidate === "object" && candidate !== null && !Array.isArray(candidate);
}
function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function isNullableNumber(value: unknown): value is number | null {
  return value === null || isNonNegativeNumber(value);
}

if (!isRecord(value)) {
  console.error("A result must be one JSON object, not an array or scalar.");
  process.exit(1);
}

const requiredStrings = ["task", "agent", "model"] as const;
const requiredCounters = [
  "run",
] as const;
const nullableCounters = [
  "filesRead",
  "uniqueFilesRead",
  "filesModified",
  "inputTokens",
  "cachedInputTokens",
  "outputTokens",
  "totalTokens",
  "estimatedContextTokens",
  "changedCodeTokens",
  "linesAdded",
  "linesRemoved",
  "durationMs",
  "regressionCount",
] as const;
const optionalNullableCounters = ["reasoningTokens", "cacheWriteTokens"] as const;

const errors: string[] = [];
for (const key of requiredStrings) if (typeof value[key] !== "string" || !value[key]) errors.push(`${key} must be a non-empty string`);
if (value.architecture !== "clean" && value.architecture !== "local") errors.push("architecture must be clean or local");
for (const key of requiredCounters) if (!isNonNegativeNumber(value[key])) errors.push(`${key} must be a non-negative number`);
for (const key of nullableCounters) if (!isNullableNumber(value[key])) errors.push(`${key} must be a non-negative number or null`);
for (const key of optionalNullableCounters) if (value[key] !== undefined && !isNullableNumber(value[key])) errors.push(`${key} must be a non-negative number or null when supplied`);
if (typeof value.testsPassed !== "boolean") errors.push("testsPassed must be boolean");
if (typeof value.firstAttemptSuccess !== "boolean") errors.push("firstAttemptSuccess must be boolean");
if (value.testsFailed !== undefined && !isNullableNumber(value.testsFailed)) errors.push("testsFailed must be a non-negative number or null when supplied");

if (errors.length) {
  console.error(`Invalid benchmark result:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}

const result = value as unknown as BenchmarkResult;
if (output) {
  const destination = resolve(output);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Validated and wrote ${destination}`);
} else {
  console.log(`Valid benchmark result: ${input}`);
}
