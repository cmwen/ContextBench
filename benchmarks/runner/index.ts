import { antigravityAdapter } from "./antigravity.ts";
import { codexAdapter } from "./codex.ts";
import { copilotAdapter } from "./copilot.ts";
import { grokAdapter } from "./grok.ts";
import type { CliAdapter } from "./types.ts";

export type CliProvider = CliAdapter["id"];

const adapters: Record<CliProvider, CliAdapter> = {
  codex: codexAdapter,
  copilot: copilotAdapter,
  grok: grokAdapter,
  antigravity: antigravityAdapter,
};

export function adapterFor(provider: CliProvider): CliAdapter {
  return adapters[provider];
}

export const supportedProviders = Object.keys(adapters) as CliProvider[];
