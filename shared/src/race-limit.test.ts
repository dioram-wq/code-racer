import { describe, expect, it } from "vitest";
import { RACE_LIMIT_MS } from "./index.js";

describe("RACE_LIMIT_MS", () => {
  it("is five minutes", () => {
    expect(RACE_LIMIT_MS).toBe(5 * 60 * 1000);
  });
});
