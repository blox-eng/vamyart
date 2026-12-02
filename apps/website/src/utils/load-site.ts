import { appRouter } from "@vamy/db/trpc";
import { createContext } from "@vamy/db/trpc/context";
import { allContent } from "./local-content";

type MenuLink = { label: string; url: string };
type MenuReader = { menu: { public: () => Promise<{ links: MenuLink[]; button: MenuLink | null }> } };

// allContent() types the site as null; Header and the pages read it untyped.
type Site = { header: { primaryLinks: unknown[]; secondaryLinks: unknown[]; [key: string]: any }; [key: string]: any };

// Header's link list resolves components by __metadata.modelName, which allContent() adds to the links it reads.
const toHeaderLink = ({ label, url }: MenuLink, style: "secondary" | "primary") => {
  const type = style === "primary" ? "Button" : "Link";
  return { label, altText: label, url, icon: "arrowRight", iconPosition: "right", style, type, __metadata: { modelName: type } };
};

export async function loadSite(caller: MenuReader = appRouter.createCaller(createContext)) {
  const site = allContent().props.site as unknown as Site;
  const { links, button } = await caller.menu.public();
  site.header.primaryLinks = links.map((link) => toHeaderLink(link, "secondary"));
  site.header.secondaryLinks = button ? [toHeaderLink(button, "primary")] : [];
  return site;
}
