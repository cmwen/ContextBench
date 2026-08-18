import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Architecture, BenchmarkResult } from "./schema";

const root = resolve(process.argv[2] ?? "benchmarks/results");

function resultFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? resultFiles(path) : entry.name.endsWith(".json") ? [path] : [];
  });
}

function isBenchmarkResult(value: unknown): value is BenchmarkResult {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).task === "string"
    && ((value as Record<string, unknown>).architecture === "clean" || (value as Record<string, unknown>).architecture === "local")
    && typeof (value as Record<string, unknown>).run === "number";
}

function readResults(): BenchmarkResult[] {
  return resultFiles(root).flatMap((file) => {
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8"));
      return (Array.isArray(parsed) ? parsed : [parsed]).filter(isBenchmarkResult);
    } catch (error) {
      console.warn(`Skipping ${file}: ${(error as Error).message}`);
      return [];
    }
  });
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
function standardDeviation(values: number[]): number | null {
  if (!values.length) return null;
  const average = mean(values)!;
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2))!);
}
function numbers(results: BenchmarkResult[], field: keyof BenchmarkResult): number[] {
  return results.map((result) => result[field]).filter((value): value is number => typeof value === "number");
}
function contextTokens(result: BenchmarkResult): number | null {
  return result.inputTokens ?? result.estimatedContextTokens;
}
function format(value: number | null, suffix = ""): string {
  return value === null ? "n/a" : `${value % 1 ? value.toFixed(1) : value}${suffix}`;
}

const results = readResults();
if (!results.length) {
  console.log(`No result JSON files found under ${root}. Record runs there before analysing.`);
  process.exit(0);
}

console.log(`Analysed ${results.length} run${results.length === 1 ? "" : "s"} from ${root}\n`);
console.log("Architecture | Runs | Avg files read | Avg unique | Avg files changed | Change surface | Avg context tokens | Success | Avg amplification | Locality");
console.log("-------------|------|----------------|------------|--------------------|----------------|---------------------|---------|-------------------|---------");
for (const architecture of ["clean", "local"] as Architecture[]) {
  const group = results.filter((result) => result.architecture === architecture);
  const reads = numbers(group, "filesRead");
  const uniqueReads = numbers(group, "uniqueFilesRead");
  const changed = numbers(group, "filesModified");
  const context = group.flatMap((result) => {
    const tokens = contextTokens(result);
    return tokens === null ? [] : [tokens];
  });
  const surfaces = group.flatMap((result) =>
    result.filesModified === null || result.modulesModified === null || result.modulesModified === undefined
      ? []
      : [result.filesModified + result.modulesModified],
  );
  const ratios = group.flatMap((result) => {
    const tokens = contextTokens(result);
    return tokens !== null && result.changedCodeTokens && result.changedCodeTokens > 0 ? [tokens / result.changedCodeTokens] : [];
  });
  const success = group.filter((result) => result.testsPassed && result.firstAttemptSuccess).length;
  const locality = group.flatMap((result) => result.relevantFeatureFiles && result.uniqueFilesRead ? [new Set(result.relevantFeatureFiles).size / result.uniqueFilesRead] : []);
  console.log(`${architecture.padEnd(12)} | ${String(group.length).padStart(4)} | ${format(mean(reads)).padStart(14)} | ${format(mean(uniqueReads)).padStart(10)} | ${format(mean(changed)).padStart(18)} | ${format(mean(surfaces)).padStart(14)} | ${format(mean(context)).padStart(19)} | ${group.length ? `${((success / group.length) * 100).toFixed(0)}%`.padStart(7) : "n/a"} | ${format(mean(ratios), "x").padStart(17)} | ${format(mean(locality), "").padStart(7)}`);
  if (group.length) console.log(`  ${architecture} median/std dev: files read ${format(median(reads))}/${format(standardDeviation(reads))}, files changed ${format(median(changed))}/${format(standardDeviation(changed))}, context ${format(median(context))}/${format(standardDeviation(context))}`);
}

console.log("\nIndividual runs:");
for (const result of results) console.log(`${result.task}\t${result.architecture}\trun-${result.run}\t${result.testsPassed ? "pass" : "fail"}`);
