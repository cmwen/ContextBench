import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Explicit source aliases keep shared tests black-box while avoiding a build step. */
export default defineConfig({
  resolve: {
    alias: {
      "@contextbench/contracts": fromRoot("./contracts/src/index.ts"),
      "@contextbench/clean": fromRoot("./architectures/clean/src/index.ts"),
      "@contextbench/local": fromRoot("./architectures/local/src/index.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "architectures/**/*.test.ts", "benchmarks/**/*.test.ts"],
  },
});
