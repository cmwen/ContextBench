import { readFileSync, statSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

/** Consistent dependency-free estimate: one token per four UTF-8 characters. */
export const TOKENIZER = "character-4 heuristic (UTF-8 characters / 4, rounded up)";

interface Count {
  files: number;
  characters: number;
  loc: number;
}

function sourceFiles(path: string): string[] {
  const stat = statSync(path);
  if (stat.isFile()) return [path];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => !["node_modules", ".git", "dist", "coverage"].includes(entry.name))
    .flatMap((entry) => sourceFiles(join(path, entry.name)));
}

function countSources(sources: string[], files: number): Count {
  return sources.reduce<Count>((total, source) => ({
    files: total.files,
    characters: total.characters + [...source].length,
    loc: total.loc + (source ? source.split(/\r?\n/).length : 0),
  }), { files, characters: 0, loc: 0 });
}

function print(count: Count): void {
  console.log(`files: ${count.files}`);
  console.log(`characters: ${count.characters}`);
  console.log(`LOC: ${count.loc}`);
  console.log(`tokens: ${Math.ceil(count.characters / 4)}`);
  console.log(`tokenizer: ${TOKENIZER}`);
}

function countDiff(diff: string): Count {
  const changedLines = diff.split(/\r?\n/).filter((line) =>
    (line.startsWith("+") && !line.startsWith("+++")) ||
    (line.startsWith("-") && !line.startsWith("---")),
  ).map((line) => line.slice(1));
  const files = new Set(diff.match(/^diff --git a\/(.+?) b\//gm) ?? []).size;
  return countSources(changedLines, files);
}

const args = process.argv.slice(2);
if (args.includes("--help") || !args.length) {
  console.log("Usage: pnpm tokens <file-or-directory> [...paths]");
  console.log("       pnpm tokens --diff <diff-file>");
  console.log("       pnpm tokens --git-diff [git diff arguments]");
  process.exit(args.length ? 0 : 1);
}

if (args[0] === "--diff") {
  if (!args[1] || args.length !== 2) throw new Error("--diff requires exactly one diff file path");
  print(countDiff(readFileSync(args[1], "utf8")));
} else if (args[0] === "--git-diff") {
  const diff = spawnSync("git", ["diff", "--no-ext-diff", ...args.slice(1)], { encoding: "utf8" });
  if (diff.status !== 0) throw new Error(diff.stderr || "git diff failed");
  print(countDiff(diff.stdout));
} else {
  const selected = [...new Set(args.flatMap(sourceFiles))];
  print(countSources(selected.map((file) => readFileSync(file, "utf8")), selected.length));
}
