import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { CategoryPicker } from "./CategoryPicker";
import { PieceFacts } from "./PieceFacts";
import { NewPieceFormBody } from "./NewPieceFormBody";
import {
  defaultCategoryId, isPhotograph, parseEdition, pieceRefreshPaths, printOrNull, type PieceCategory,
} from "./piece-category-logic";

const cats: PieceCategory[] = [
  { id: "p2", title: "Studies", kind: "painting", published: true, sortOrder: 3 },
  { id: "ph", title: "Photographs", kind: "photograph", published: false, sortOrder: 1 },
  { id: "p1", title: "Paintings", kind: "painting", published: true, sortOrder: 2 },
];
const facts = { medium: "Oil", dimensions: "40 x 50", printProcess: "Pigment print" };
const noop = () => {};

describe("category picker", () => {
  it("is a labelled group of aria-pressed buttons, hidden ones marked", () => {
    const html = renderToStaticMarkup(<CategoryPicker categories={cats} value="p1" onChange={noop} />);
    expect(html).toContain(">Category<");
    expect(html).toMatch(/aria-pressed="true"[^>]*>Paintings</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Studies</);
    expect(html).toContain("Photographs (hidden)");
  });
});

describe("new piece default", () => {
  it("is the first painting category by sortOrder", () => {
    expect(defaultCategoryId(cats)).toBe("p1");
    expect(defaultCategoryId([cats[1]])).toBeNull();
  });
});

describe("piece facts", () => {
  const render = (photograph: boolean, editionText = "") =>
    renderToStaticMarkup(<PieceFacts photograph={photograph} value={facts} editionText={editionText} onChange={noop} onEditionChange={noop} />);

  it("shows Medium and Dimensions for paintings, no Print or Edition", () => {
    const html = render(false);
    expect(html).toContain(">Medium<");
    expect(html).toContain(">Dimensions<");
    expect(html).not.toContain(">Print<");
    expect(html).not.toContain(">Edition<");
  });

  it("shows Print, Edition and Size for photographs", () => {
    const html = render(true, "5");
    expect(html).toContain(">Print<");
    expect(html).toContain(">Size<");
    expect(html).not.toContain(">Dimensions<");
    expect(html).toMatch(/type="number"[^>]*min="1"[^>]*step="1"|min="1"[^>]*step="1"[^>]*type="number"/);
    expect(html).toContain("Leave blank for an open edition");
    expect(html).toContain('value="5"');
  });

  it("knows which category is a photograph", () => {
    expect(isPhotograph(cats, "ph")).toBe(true);
    expect(isPhotograph(cats, "p1")).toBe(false);
    expect(isPhotograph(cats, null)).toBe(false);
  });
});

describe("save values", () => {
  it("blank edition is open (null); positive whole numbers pass; others are invalid", () => {
    expect(parseEdition("")).toBeNull();
    expect(parseEdition(" 12 ")).toBe(12);
    expect(parseEdition("0")).toBeUndefined();
    expect(parseEdition("2.5")).toBeUndefined();
    expect(parseEdition("-3")).toBeUndefined();
  });

  it("sends empty Print text as null", () => {
    expect(printOrNull("")).toBeNull();
    expect(printOrNull("   ")).toBeNull();
    expect(printOrNull(null)).toBeNull();
    expect(printOrNull(" Pigment print ")).toBe("Pigment print");
  });
});

describe("refresh after a category change", () => {
  it("passes both published walls to pieceRevalidatePaths", () => {
    const paths = pieceRefreshPaths("fog-study", ["sofia"])(["/gallery/", "/photographs/"]);
    expect(paths).toEqual(expect.arrayContaining([
      "/gallery/", "/photographs/", "/gallery/collections/sofia/", "/photographs/collections/sofia/", "/gallery/fog-study/",
    ]));
  });
});

describe("new piece form body", () => {
  const values = {
    title: "", year: "", medium: "", dimensions: "", printProcess: "", excerpt: "", description: "",
    seoTitle: "", seoDescription: "", status: "available" as const, published: false, categoryId: null,
  };
  const render = (categoryId: string, ready = true) =>
    renderToStaticMarkup(
      <NewPieceFormBody form={values} setForm={noop} editionText="" setEditionText={noop} categories={cats}
        categoriesReady={ready} categoryId={categoryId} previewSlug="" pending={false} onSubmit={noop} onCancel={noop} />,
    );

  it("shows Print, Edition and Size and no Medium for a photograph category", () => {
    const html = render("ph");
    expect(html).toContain(">Print<");
    expect(html).toContain(">Edition<");
    expect(html).toContain(">Size<");
    expect(html).toContain("Leave blank for an open edition");
    expect(html).not.toContain(">Medium<");
  });

  it("keeps Medium and Dimensions for a painting category", () => {
    const html = render("p1");
    expect(html).toContain(">Medium<");
    expect(html).toContain(">Dimensions<");
    expect(html).not.toContain(">Print<");
  });

  it("disables Create until the categories have loaded", () => {
    expect(render("p1", false)).toMatch(/<button[^>]*disabled=""[^>]*>Create piece<\/button>/);
    expect(render("p1", true)).not.toMatch(/<button[^>]*disabled=""[^>]*>Create piece<\/button>/);
  });
});
