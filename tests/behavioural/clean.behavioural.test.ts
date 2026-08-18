import { describe, test } from "vitest";
import { createCommerceSystem } from "@contextbench/clean";
import { commerceBehaviour } from "./commerce.contract.js";

describe("Clean / DRY architecture", () => {
  commerceBehaviour(test, createCommerceSystem);
});
