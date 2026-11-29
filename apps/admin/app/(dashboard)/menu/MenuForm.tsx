"use client";

import { useEffect, useState } from "react";
import { MENU_LABEL_MAX, MENU_MAX_ITEMS, MENU_PAGES, type Menu } from "@vamy/db/site-menu";
import {
  BUTTON_KEY,
  PAGE_NAMES,
  choiceOf,
  clipLabel,
  submitMenu,
  targetFromChoice,
  toMenu,
  withKeys,
  type Row,
} from "./menu-form-logic";

export type CategoryOption = { id: string; title: string; published: boolean };

interface Props {
  initial: Menu;
  categories: CategoryOption[];
  saving: boolean;
  onSave: (menu: Menu) => Promise<void> | void;
}

const field = "border px-3 py-2 rounded text-sm min-h-11";

export function MenuForm({ initial, categories, saving, onSave }: Props) {
  const start = withKeys(initial);
  const [items, setItems] = useState<Row[]>(start.items);
  const [button, setButton] = useState<Row | null>(start.button);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [nextKey, setNextKey] = useState(100);

  const dirty = JSON.stringify(toMenu(items, button)) !== baseline;
  const full = items.length >= MENU_MAX_ITEMS;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const patch = (key: string, change: Partial<Row>) => {
    setErrors(({ [key]: _cleared, ...rest }) => rest);
    if (key === BUTTON_KEY) setButton((b) => (b ? { ...b, ...change } : b));
    else setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  };

  const move = (index: number, direction: -1 | 1) =>
    setItems((rows) => {
      const next = [...rows];
      const j = index + direction;
      if (j < 0 || j >= next.length) return rows;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  const addItem = () => {
    setItems((rows) => [...rows, { key: `new-${nextKey}`, label: "", target: { type: "page", path: "/" } }]);
    setNextKey((n) => n + 1);
  };

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      const result = await submitMenu(items, button, onSave);
      setErrors(result.errors);
      if (Object.keys(result.errors).length === 0) setBaseline(JSON.stringify(toMenu(items, button)));
    } catch {
      // The page already toasted the reason; the menu stays unsaved so the artist can retry.
    }
  }

  function renderRow(row: Row, opts: { index?: number; onRemove: () => void; removeLabel: string }) {
    const { index, onRemove, removeLabel } = opts;
    const error = errors[row.key];
    const { target } = row;
    const category = target.type === "category" ? categories.find((c) => c.id === target.id) : undefined;
    const idPrefix = `row-${row.key}`;
    return (
      <div key={row.key} className="border rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor={`${idPrefix}-label`} className="block text-xs text-muted mb-1">Shown as</label>
            <input
              id={`${idPrefix}-label`}
              className={`${field} w-full`}
              maxLength={MENU_LABEL_MAX}
              value={row.label}
              onChange={(e) => patch(row.key, { label: clipLabel(e.target.value) })}
              aria-invalid={!!error}
            />
          </div>
          <div className="flex-1">
            <label htmlFor={`${idPrefix}-target`} className="block text-xs text-muted mb-1">Goes to</label>
            <select
              id={`${idPrefix}-target`}
              className={`${field} w-full bg-paper`}
              value={choiceOf(row.target)}
              onChange={(e) => patch(row.key, { target: targetFromChoice(e.target.value, row.target) })}
            >
              <optgroup label="Categories">
                {categories.map((c) => (
                  <option key={c.id} value={`category:${c.id}`}>
                    {c.title}{c.published ? "" : " (hidden)"}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Pages">
                {MENU_PAGES.map((path) => (
                  <option key={path} value={`page:${path}`}>{PAGE_NAMES[path]}</option>
                ))}
              </optgroup>
              <option value="link">Link…</option>
            </select>
          </div>
        </div>
        {row.target.type === "link" && (
          <div>
            <label htmlFor={`${idPrefix}-url`} className="block text-xs text-muted mb-1">Link address</label>
            <input
              id={`${idPrefix}-url`}
              type="url"
              className={`${field} w-full`}
              placeholder="https://"
              value={row.target.url}
              onChange={(e) => patch(row.key, { target: { type: "link", url: e.target.value } })}
              aria-invalid={!!error}
            />
          </div>
        )}
        {category && !category.published && (
          <p className="text-xs text-muted">Hidden on the site until {category.title} is shown again</p>
        )}
        {error && <p role="alert" className="text-xs text-neg">{error}</p>}
        <div className="flex gap-2 flex-wrap">
          {index !== undefined && (
            <>
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} title="Move up"
                className="border rounded text-xs disabled:opacity-30 min-h-11 min-w-11 inline-flex items-center justify-center">↑</button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === items.length - 1} title="Move down"
                className="border rounded text-xs disabled:opacity-30 min-h-11 min-w-11 inline-flex items-center justify-center">↓</button>
            </>
          )}
          <button type="button" onClick={onRemove}
            className="border text-neg px-3 min-h-11 inline-flex items-center rounded text-xs">{removeLabel}</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <section className="space-y-3" aria-label="Menu items">
        {items.length === 0 && <p className="text-sm text-faint">No menu items yet. Add one below.</p>}
        {items.map((row, index) =>
          renderRow(row, { index, removeLabel: "Remove", onRemove: () => setItems((rows) => rows.filter((r) => r.key !== row.key)) }),
        )}
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" onClick={addItem} disabled={full}
            className="border px-4 min-h-11 inline-flex items-center rounded text-sm disabled:opacity-50">Add item</button>
          {full && <p className="text-xs text-muted">The menu holds four. Remove one to add another.</p>}
        </div>
      </section>

      <section className="space-y-3" aria-label="Button">
        <h2 className="text-lg font-light">Button</h2>
        <p className="text-xs text-muted">Shown apart from the links, and it does not count toward the four.</p>
        {button ? (
          renderRow(button, { removeLabel: "Remove button", onRemove: () => setButton(null) })
        ) : (
          <button type="button" onClick={() => setButton({ key: BUTTON_KEY, label: "", target: { type: "page", path: "/get-a-piece" } })}
            className="border px-4 min-h-11 inline-flex items-center rounded text-sm">Add button</button>
        )}
      </section>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={!dirty || saving}
          className="bg-ink text-paper px-4 min-h-11 inline-flex items-center rounded text-sm disabled:opacity-50">
          {saving ? "Saving…" : "Save menu"}
        </button>
        {!dirty && <p className="text-xs text-muted">Nothing to save yet. Change an item and this lights up.</p>}
      </div>
    </form>
  );
}
