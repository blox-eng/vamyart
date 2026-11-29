import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MenuForm } from "./MenuForm";
import { clipLabel, submitMenu, type Row } from "./menu-form-logic";

const categories = [
  { id: "11111111-1111-4111-8111-111111111111", title: "Paintings", published: true },
  { id: "22222222-2222-4222-8222-222222222222", title: "Photography", published: false },
];

const row = (over: Partial<Row> = {}): Row => ({
  key: "a",
  label: "About",
  target: { type: "page", path: "/about" },
  ...over,
});

const fourItems = (): Row[] => ["a", "b", "c", "d"].map((key) => row({ key, label: `Item ${key}` }));

describe("MenuForm", () => {
  const render = (items: Row[]) =>
    renderToStaticMarkup(
      <MenuForm
        initial={{
          items: items.map(({ label, target }) => ({ label, target })),
          button: null,
        }}
        categories={categories}
        saving={false}
        onSave={vi.fn()}
      />,
    );

  it("disables Add item at four and says why", () => {
    const html = render(fourItems());
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add item<\/button>/);
    expect(html).toContain("The menu holds four. Remove one to add another.");
  });

  it("keeps Add item enabled below four", () => {
    const html = render(fourItems().slice(0, 2));
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Add item<\/button>/);
    expect(html).not.toContain("The menu holds four");
  });

  it("caps the label input at 24 characters", () => {
    expect(render([row()])).toContain('maxLength="24"');
  });

  it("hints when an item points at a hidden category", () => {
    const html = render([
      row({ label: "Photos", target: { type: "category", id: categories[1].id } }),
    ]);
    expect(html).toContain("Hidden on the site until Photography is shown again");
    expect(html).toContain("Photography (hidden)");
  });

  it("starts with Save disabled because nothing changed", () => {
    expect(render([row()])).toMatch(/<button[^>]*disabled=""[^>]*>Save menu<\/button>/);
  });
});

describe("clipLabel", () => {
  it("cuts a 25-character paste to 24", () => {
    expect(clipLabel("x".repeat(25))).toHaveLength(24);
  });
});

describe("submitMenu", () => {
  it("rejects a non-https link inline and never saves", async () => {
    const save = vi.fn();
    const result = await submitMenu(
      [row({ target: { type: "link", url: "http://example.com" } })],
      null,
      save,
    );
    expect(result.errors).toEqual({ a: "Links must start with https://" });
    expect(save).not.toHaveBeenCalled();
  });

  it("explains an empty label", async () => {
    const save = vi.fn();
    const result = await submitMenu([row({ label: "  " })], null, save);
    expect(result.errors.a).toMatch(/name/i);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves a valid menu with the keys stripped", async () => {
    const save = vi.fn();
    const result = await submitMenu([row()], null, save);
    expect(result.errors).toEqual({});
    expect(save).toHaveBeenCalledWith({
      items: [{ label: "About", target: { type: "page", path: "/about" } }],
      button: null,
    });
  });

  it("reports an issue on the button under its own key", async () => {
    const save = vi.fn();
    const result = await submitMenu(
      [],
      row({ key: "button", target: { type: "link", url: "nope" } }),
      save,
    );
    expect(result.errors).toEqual({ button: "Links must start with https://" });
  });
});
