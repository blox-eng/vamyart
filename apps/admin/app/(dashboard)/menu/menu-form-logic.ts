import { MENU_LABEL_MAX, MENU_PAGES, menuSchema, type Menu, type MenuItem } from "@vamy/db/site-menu";

export type Row = MenuItem & { key: string };

export const BUTTON_KEY = "button";

export function clipLabel(value: string): string {
  return value.slice(0, MENU_LABEL_MAX);
}

export function withKeys(menu: Menu): { items: Row[]; button: Row | null } {
  return {
    items: menu.items.map((item, i) => ({ ...item, key: `item-${i}` })),
    button: menu.button ? { ...menu.button, key: BUTTON_KEY } : null,
  };
}

function stripKey({ label, target }: Row): MenuItem {
  return { label, target };
}

export function toMenu(items: Row[], button: Row | null): Menu {
  return { items: items.map(stripKey), button: button ? stripKey(button) : null };
}

const FIELD_MESSAGES: Record<string, string> = {
  label: `Give this item a name of 1 to ${MENU_LABEL_MAX} characters.`,
  url: "Links must start with https://",
  path: "Pick a page from the list.",
  id: "Pick where this item goes.",
  target: "Pick where this item goes.",
};

function messageFor(path: PropertyKey[]): string {
  const field = String(path[path.length - 1]);
  return FIELD_MESSAGES[field] ?? "Check this item and try again.";
}

// First zod issue per row, keyed by the row's key.
export function validateMenu(items: Row[], button: Row | null): Record<string, string> {
  const result = menuSchema.safeParse(toMenu(items, button));
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const [section, index] = issue.path;
    const key = section === "button" ? BUTTON_KEY : section === "items" && typeof index === "number" ? items[index]?.key : undefined;
    if (key && !(key in errors)) errors[key] = messageFor(issue.path);
  }
  return errors;
}

export async function submitMenu(
  items: Row[],
  button: Row | null,
  save: (menu: Menu) => Promise<void> | void,
): Promise<{ errors: Record<string, string> }> {
  const errors = validateMenu(items, button);
  if (Object.keys(errors).length > 0) return { errors };
  await save(toMenu(items, button));
  return { errors };
}

export const PAGE_NAMES: Record<string, string> = {
  "/": "Home",
  "/about": "About",
  "/get-a-piece": "Get a piece",
  "/letters/welcome": "Letters",
};

export type TargetChoice = string; // "category:<id>" | "page:<path>" | "link"

export function choiceOf(target: MenuItem["target"]): TargetChoice {
  if (target.type === "category") return `category:${target.id}`;
  if (target.type === "page") return `page:${target.path}`;
  return "link";
}

export function targetFromChoice(choice: TargetChoice, previous: MenuItem["target"]): MenuItem["target"] {
  if (choice === "link") return previous.type === "link" ? previous : { type: "link", url: "https://" };
  if (choice.startsWith("category:")) return { type: "category", id: choice.slice("category:".length) };
  return { type: "page", path: choice.slice("page:".length) as (typeof MENU_PAGES)[number] };
}
