import { describe, it, expect } from "vitest";
import { partCount } from "./PaletteEditor";

describe("partCount", () => {
  it("rounds a typed fraction to a whole part, which the save accepts", () => {
    expect(partCount("1.5")).toBe(2);
    expect(partCount("2.4")).toBe(2);
  });

  it("keeps the count between 1 and 20", () => {
    expect(partCount("")).toBe(1);
    expect(partCount("0.2")).toBe(1);
    expect(partCount("99")).toBe(20);
  });
});
