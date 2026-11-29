import { describe, expect, it, vi } from "vitest";
import { loadSite } from "./load-site";

const menu = {
  links: [
    { label: "paintings", url: "/gallery" },
    { label: "about", url: "/about" },
  ],
  button: { label: "write to us", url: "/get-a-piece" },
};

describe("loadSite", () => {
  it("builds the header links from the studio menu and keeps the logo", async () => {
    const site = await loadSite({ menu: { public: vi.fn().mockResolvedValue(menu) } });

    expect(site.header.primaryLinks.map((l: { label: string }) => l.label)).toEqual(["paintings", "about"]);
    expect(site.header.primaryLinks[0]).toEqual({
      label: "paintings",
      altText: "paintings",
      url: "/gallery",
      icon: "arrowRight",
      iconPosition: "right",
      style: "secondary",
      type: "Link",
      __metadata: { modelName: "Link" },
    });
    expect(site.header.secondaryLinks).toEqual([
      {
        label: "write to us",
        altText: "write to us",
        url: "/get-a-piece",
        icon: "arrowRight",
        iconPosition: "right",
        style: "primary",
        type: "Button",
        __metadata: { modelName: "Button" },
      },
    ]);
    expect(site.header.logo.url).toBeTruthy();
  });

  it("leaves no secondary links when the menu has no button", async () => {
    const site = await loadSite({ menu: { public: async () => ({ ...menu, button: null }) } });
    expect(site.header.secondaryLinks).toEqual([]);
  });

  it("rejects when the menu cannot be read", async () => {
    await expect(
      loadSite({ menu: { public: vi.fn().mockRejectedValue(new Error("db down")) } }),
    ).rejects.toThrow("db down");
  });
});
