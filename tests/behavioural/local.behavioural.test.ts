import { describe, test } from "vitest";
import { createCommerceSystem } from "@contextbench/local";
import { commerceBehaviour } from "./commerce.contract.js";

describe("Context-local architecture", () => {
  commerceBehaviour(test, createCommerceSystem);
});
