import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, promises as fs } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { adapterFor, supportedProviders, type CliProvider } from "../runner/index.ts";
import { startOtlpCaptureServer } from "../runner/otlp.ts";
import type { CliCommand, CliRunRequest, NativeTokenTelemetry } from "../runner/types.ts";
import type { Architecture, BenchmarkResult } from "../../analysis/schema.ts";

interface RunOptions {
  provider: CliProvider;
  taskPath: string;
  architecture: Architecture;
  run: number;
  model?: string;
  baseline: string;
  workdir?: string;
  execute: boolean;
  autoApprove: boolean;
  cleanup: boolean;
  overwrite: boolean;
}

interface ProcessOutcome {
  exitCode: number | null;
  durationMs: number;
  error: string | null;
}

const usage = `Usage:
  pnpm benchmark:run --provider <${supportedProviders.join("|")}> --task <task.md> --architecture <clean|local> --run <n> [options]

Options:
  --model <id>              Pin the provider model for this attempt.
  --baseline <ref>          Commit/ref for a fresh worktree (default: HEAD).
  --workdir <path>          Use an already-created isolated worktree instead.
  --execute                 Invoke the CLI. Without it, print a no-cost dry-run plan.
  --auto-approve            Explicitly enable each CLI's unattended tool mode.
  --cleanup                 Remove a runner-created worktree after collecting evidence.
  --overwrite               Replace an existing result directory for this run.

--execute requires --auto-approve. The runner keeps tool execution confined to a fresh worktree when --workdir is omitted. It never invokes CodeBurn.`;

function fail(message: string): never {
  throw new Error(`${message}\n\n${usage}`);
}

function valueAfter(args: string[], index: number, flag: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) fail(`${flag} requires a value`);
  return value;
}

function parseOptions(args: string[]): RunOptions | null {
  if (args.includes("--help") || args.includes("-h")) return null;
  const values: Partial<Record<"provider" | "taskPath" | "architecture" | "run" | "model" | "baseline" | "workdir", string>> = {};
  let execute = false;
  let autoApprove = false;
  let cleanup = false;
  let overwrite = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--execute") { execute = true; continue; }
    if (arg === "--auto-approve") { autoApprove = true; continue; }
    if (arg === "--cleanup") { cleanup = true; continue; }
    if (arg === "--overwrite") { overwrite = true; continue; }
    const key = arg === "--provider" ? "provider" : arg === "--task" ? "taskPath" : arg === "--architecture" ? "architecture" : arg === "--run" ? "run" : arg === "--model" ? "model" : arg === "--baseline" ? "baseline" : arg === "--workdir" ? "workdir" : null;
    if (!key) fail(`Unknown option: ${arg}`);
    values[key] = valueAfter(args, index, arg);
    index += 1;
  }
  if (!values.provider || !supportedProviders.includes(values.provider as CliProvider)) fail(`--provider must be one of ${supportedProviders.join(", ")}`);
  if (!values.taskPath) fail("--task is required");
  if (values.architecture !== "clean" && values.architecture !== "local") fail("--architecture must be clean or local");
  const run = Number(values.run);
  if (!Number.isSafeInteger(run) || run < 1) fail("--run must be a positive integer");
  if (execute && !autoApprove) fail("--execute requires --auto-approve so the permission change is deliberate");
  if (cleanup && values.workdir) fail("--cleanup can only remove a runner-created worktree, not --workdir");
  return {
    provider: values.provider as CliProvider,
    taskPath: values.taskPath,
    architecture: values.architecture,
    run,
    model: values.model,
    baseline: values.baseline ?? "HEAD",
    workdir: values.workdir,
    execute,
    autoApprove,
    cleanup,
    overwrite,
  };
}

function taskId(taskPath: string): string {
  return basename(taskPath).replace(/\.md$/i, "");
}

function runLabel(run: number): string {
  return `run-${String(run).padStart(2, "0")}`;
}

function generatedWorktree(root: string, task: string, architecture: Architecture, run: number): string {
  return join(root, ".contextbench", "worktrees", task, architecture, runLabel(run));
}

function taskPrompt(task: string, architecture: Architecture): string {
  return `You are performing one isolated ContextBench benchmark run.\n\nImplement exactly the task specification below in architectures/${architecture}. Preserve the existing public contract and behavioral equivalence. The shared behavioral suite is canonical. Do not edit the other architecture, shared behavioral tests, benchmark scripts, result files, or task specifications. Work independently with no follow-up prompt. Run the relevant test suite before you finish.\n\nTask specification:\n${task.trim()}\n`;
}

async function runProcess(command: CliCommand, cwd: string, stdoutPath: string, stderrPath: string): Promise<ProcessOutcome> {
  await fs.mkdir(dirname(stdoutPath), { recursive: true });
  const startedAt = Date.now();
  return new Promise((resolveProcess) => {
    const stdout = createWriteStream(stdoutPath, { flags: "a" });
    const stderr = createWriteStream(stderrPath, { flags: "a" });
    let settled = false;
    const finish = (exitCode: number | null, error: string | null) => {
      if (settled) return;
      settled = true;
      stdout.end();
      stderr.end();
      Promise.all([
        new Promise<void>((done) => stdout.once("finish", done)),
        new Promise<void>((done) => stderr.once("finish", done)),
      ]).then(() => resolveProcess({ exitCode, error, durationMs: Date.now() - startedAt }));
    };
    let child;
    try {
      child = spawn(command.executable, command.args, {
        cwd,
        env: command.environment,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      stderr.write(`${(error as Error).message}\n`);
      finish(null, (error as Error).message);
      return;
    }
    child.stdout?.pipe(stdout, { end: false });
    child.stderr?.pipe(stderr, { end: false });
    child.once("error", (error) => {
      stderr.write(`${error.message}\n`);
      finish(null, error.message);
    });
    child.once("close", (code) => finish(code, null));
  });
}

async function runUtility(executable: string, args: string[], cwd: string, outputPath: string): Promise<ProcessOutcome> {
  return runProcess({ executable, args, environment: { ...process.env } }, cwd, outputPath, outputPath);
}

async function textCommand(executable: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolveText, reject) => {
    const child = spawn(executable, args, { cwd, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolveText(stdout.trim()) : reject(new Error(stderr || `${executable} exited ${code}`)));
  });
}

async function commandVersion(executable: string, cwd: string): Promise<string | null> {
  try {
    return await textCommand(executable, ["--version"], cwd);
  } catch {
    return null;
  }
}

function changedCodeTokens(diff: string): number {
  const content = diff.split(/\r?\n/)
    .filter((line) => (line.startsWith("+") && !line.startsWith("+++")) || (line.startsWith("-") && !line.startsWith("---")))
    .map((line) => line.slice(1))
    .join("\n");
  return content ? Math.ceil([...content].length / 4) : 0;
}

async function diffSummary(workdir: string, baseline: string): Promise<{ files: string[]; added: number; removed: number; tokens: number }> {
  const files = (await textCommand("git", ["diff", "--name-only", "--no-ext-diff", baseline], workdir)).split(/\r?\n/).filter(Boolean);
  const numstat = await textCommand("git", ["diff", "--numstat", "--no-ext-diff", baseline], workdir);
  const totals = numstat.split(/\r?\n/).reduce((total, line) => {
    const [added, removed] = line.split("\t");
    return {
      added: total.added + (Number.isFinite(Number(added)) ? Number(added) : 0),
      removed: total.removed + (Number.isFinite(Number(removed)) ? Number(removed) : 0),
    };
  }, { added: 0, removed: 0 });
  const diff = await textCommand("git", ["diff", "--no-ext-diff", "--unified=0", baseline], workdir);
  return { files, ...totals, tokens: changedCodeTokens(diff) };
}

function nullable(value: number | null | undefined): number | null {
  return value ?? null;
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  if (!options) { console.log(usage); return; }
  const root = resolve(".");
  const taskPath = resolve(root, options.taskPath);
  if (!existsSync(taskPath)) fail(`Task file not found: ${taskPath}`);
  const task = await fs.readFile(taskPath, "utf8");
  const id = taskId(taskPath);
  const resultDirectory = join(root, "benchmarks", "results", id, options.architecture, runLabel(options.run));
  const rawDirectory = join(resultDirectory, "raw");
  const workdir = options.workdir ? resolve(root, options.workdir) : generatedWorktree(root, id, options.architecture, options.run);
  const sessionId = randomUUID();
  const adapter = adapterFor(options.provider);
  const request: CliRunRequest = {
    prompt: taskPrompt(task, options.architecture),
    workdir,
    model: options.model,
    sessionId,
    rawDirectory,
    autoApprove: options.autoApprove,
  };

  if (!options.execute) {
    const command = adapter.buildCommand(request);
    console.log(JSON.stringify({ mode: "dry-run", provider: options.provider, task: id, architecture: options.architecture, workdir, resultDirectory, command: { executable: command.executable, args: command.args } }, null, 2));
    return;
  }
  if (existsSync(resultDirectory)) {
    if (!options.overwrite) fail(`Result directory already exists: ${resultDirectory}. Use --overwrite only when you intentionally want to replace it.`);
    await fs.rm(resultDirectory, { recursive: true, force: true });
  }
  if (options.workdir && !existsSync(workdir)) fail(`--workdir does not exist: ${workdir}`);
  if (!options.workdir && existsSync(workdir)) fail(`Runner worktree already exists: ${workdir}. Use a new run number or remove it with git worktree commands.`);
  await fs.mkdir(rawDirectory, { recursive: true });

  let createdWorktree = false;
  let baselineCommit = options.baseline;
  try {
    if (!options.workdir) {
      const worktree = await runUtility("git", ["worktree", "add", "--detach", workdir, options.baseline], root, join(rawDirectory, "worktree.log"));
      if (worktree.exitCode !== 0) throw new Error(`Could not create fresh worktree from ${options.baseline}; see ${join(rawDirectory, "worktree.log")}`);
      createdWorktree = true;
    }
    baselineCommit = await textCommand("git", ["rev-parse", options.baseline], workdir);
    let collector: Awaited<ReturnType<typeof startOtlpCaptureServer>> | null = null;
    if (options.provider === "grok") {
      collector = await startOtlpCaptureServer(join(rawDirectory, "otlp.jsonl"));
      request.otelEndpoint = collector.endpoint;
    }
    const command = adapter.buildCommand(request);
    const cliVersion = await commandVersion(command.executable, workdir);
    await fs.writeFile(join(rawDirectory, "command.json"), `${JSON.stringify({ executable: command.executable, args: command.args, provider: options.provider, sessionId, autoApprove: options.autoApprove }, null, 2)}\n`);
    let agent: ProcessOutcome;
    try {
      agent = await runProcess(command, workdir, join(rawDirectory, "events.jsonl"), join(rawDirectory, "agent.stderr.log"));
    } finally {
      await collector?.close();
    }
    const telemetrySessionId = options.provider === "antigravity" ? "" : sessionId;
    const telemetry: NativeTokenTelemetry = adapter.parseTelemetry(rawDirectory, telemetrySessionId);
    const hasDependencies = existsSync(join(workdir, "node_modules"));
    const install = hasDependencies ? null : await runUtility("pnpm", ["install", "--offline", "--frozen-lockfile"], workdir, join(rawDirectory, "install.log"));
    const test = install && install.exitCode !== 0 ? null : await runUtility("pnpm", ["test"], workdir, join(rawDirectory, "tests.log"));
    const summary = await diffSummary(workdir, baselineCommit);
    const targetRoot = `architectures/${options.architecture}/`;
    const scopeViolations = summary.files.filter((file) => !file.startsWith(targetRoot));
    const result: BenchmarkResult = {
      task: id,
      architecture: options.architecture,
      run: options.run,
      agent: options.provider,
      model: telemetry.model ?? options.model ?? "unknown-or-configured-model",
      filesRead: null,
      uniqueFilesRead: null,
      filesModified: summary.files.length,
      inputTokens: nullable(telemetry.inputTokens),
      cachedInputTokens: nullable(telemetry.cachedInputTokens),
      outputTokens: nullable(telemetry.outputTokens),
      totalTokens: nullable(telemetry.totalTokens),
      reasoningTokens: nullable(telemetry.reasoningTokens),
      cacheWriteTokens: nullable(telemetry.cacheWriteTokens),
      estimatedContextTokens: null,
      changedCodeTokens: summary.tokens,
      linesAdded: summary.added,
      linesRemoved: summary.removed,
      testsPassed: test?.exitCode === 0,
      testsFailed: test?.exitCode === 0 ? 0 : null,
      firstAttemptSuccess: agent.exitCode === 0 && test?.exitCode === 0 && scopeViolations.length === 0,
      regressionCount: test?.exitCode === 0 ? 0 : null,
      durationMs: agent.durationMs,
      providerSessionId: telemetry.providerSessionId,
      rawTelemetryPaths: telemetry.rawTelemetryPaths.map((path) => relative(root, path)),
      tokenTelemetrySource: "native-cli",
      totalTokensSource: telemetry.totalTokensSource,
      baselineCommit,
      cliVersion,
      autoApprove: options.autoApprove,
      agentExitCode: agent.exitCode,
      testExitCode: test?.exitCode ?? null,
      changedFiles: summary.files,
      modulesModified: new Set(summary.files.map((file) => dirname(file))).size,
      scopeViolations,
    };
    await fs.writeFile(join(resultDirectory, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
    console.log(`Recorded ${join(relative(root, resultDirectory), "result.json")}`);
    console.log(`Agent: ${agent.exitCode === 0 ? "completed" : "failed"}; tests: ${result.testsPassed ? "passed" : "failed"}; total tokens: ${result.totalTokens ?? "not reported"}`);
  } finally {
    if (createdWorktree && options.cleanup) {
      await runUtility("git", ["worktree", "remove", "--force", workdir], root, join(rawDirectory, "worktree-cleanup.log"));
    }
  }
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
