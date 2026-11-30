import { describe, it, expect } from "vitest";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { RESERVED_SLUGS } from "./categories";

// A category's wall lives at /<slug>/, behind the website's own pages and its
// markdown content pages. A category with one of their addresses saves, but its
// wall never shows.
const website = resolve(__dirname, "../../../../../apps/website") + "/";
const pageRoutes = readdirSync(`${website}src/pages`)
  .map((f) => f.replace(/\.(tsx|ts|jsx|js)$/, ""))
  .filter((name) => !name.startsWith("_") && !name.startsWith("["));
const contentPages = readdirSync(`${website}content/pages`)
  .map((f) => f.replace(/\.md$/, ""))
  .filter((name) => name !== "index");

describe("category addresses", () => {
  it.each([...pageRoutes, ...contentPages])("reserve the website's own /%s/", (slug) => {
    expect(RESERVED_SLUGS).toContain(slug);
  });

  it("finds the website's pages to check", () => {
    expect(pageRoutes).toContain("about");
    expect(contentPages).toContain("privacy");
  });
});
