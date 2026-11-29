import React from "react";
import { CategoryPicker } from "./CategoryPicker";
import { PieceFacts } from "./PieceFacts";
import { isPhotograph, type PieceCategory } from "./piece-category-logic";

export type NewPieceValues = {
  title: string; year: string; medium: string | null; dimensions: string | null; printProcess: string | null; excerpt: string; description: string;
  seoTitle: string; seoDescription: string; status: "available" | "bidding" | "sold"; published: boolean; categoryId: string | null;
};

export function NewPieceFormBody({ form, setForm, editionText, setEditionText, categories, categoriesReady, categoryId, previewSlug, pending, onSubmit, onCancel }: {
  form: NewPieceValues; setForm: (f: NewPieceValues) => void;
  editionText: string; setEditionText: (t: string) => void;
  categories: PieceCategory[]; categoriesReady: boolean; categoryId: string | null;
  previewSlug: string; pending: boolean; onSubmit: () => void; onCancel: () => void;
}) {
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
      className="bg-field border rounded-lg p-6 space-y-3 mb-8"
    >
      <p className="text-sm font-medium text-ink">New piece</p>
      <CategoryPicker categories={categories} value={categoryId} onChange={(id) => setForm({ ...form, categoryId: id })} />
      <div>
        <label className="block text-xs text-muted mb-1">Title</label>
        <input className="border px-2 py-1 rounded text-sm w-full max-w-md" value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })} required />
        {form.title && <p className="text-xs text-faint mt-1">URL: /gallery/{previewSlug || "…"}</p>}
      </div>
      <div className="flex gap-3 flex-wrap">
        <div>
          <label className="block text-xs text-muted mb-1">Year</label>
          <input className="border px-2 py-1 rounded text-sm w-24" value={form.year}
            onChange={(e) => setForm({ ...form, year: e.target.value })} inputMode="numeric" />
        </div>
        <div>
          <label className="block text-xs text-muted mb-1">Status</label>
          <select className="border px-2 py-1 rounded text-sm bg-field" value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as typeof form.status })}>
            <option value="available">available</option>
            <option value="bidding">bidding</option>
            <option value="sold">sold</option>
          </select>
        </div>
      </div>
      <PieceFacts
        photograph={isPhotograph(categories, categoryId)}
        value={form}
        editionText={editionText}
        onChange={(patch) => setForm({ ...form, ...patch })}
        onEditionChange={setEditionText}
      />
      <div>
        <label className="block text-xs text-muted mb-1">Excerpt (gallery card + SEO fallback)</label>
        <input className="border px-2 py-1 rounded text-sm w-full max-w-md" value={form.excerpt}
          onChange={(e) => setForm({ ...form, excerpt: e.target.value })} />
      </div>
      <div>
        <label className="block text-xs text-muted mb-1">Description (story)</label>
        <textarea className="border px-2 py-1 rounded text-sm w-full max-w-md" rows={4} value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
        <input type="checkbox" checked={form.published}
          onChange={(e) => setForm({ ...form, published: e.target.checked })} />
        Published (visible on the public gallery). Tip: add images first, then publish.
      </label>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">SEO (optional)</summary>
        <div className="mt-2 space-y-2">
          <input className="border px-2 py-1 rounded text-sm w-full max-w-md" placeholder="SEO title (defaults to title)"
            value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} />
          <input className="border px-2 py-1 rounded text-sm w-full max-w-md" placeholder="SEO description (defaults to excerpt)"
            value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} />
        </div>
      </details>
      <div className="flex gap-2">
        <button type="submit" disabled={pending || !categoriesReady}
          className="text-sm bg-ink text-paper px-4 py-1.5 rounded disabled:opacity-50">
          {pending ? "Creating…" : "Create piece"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm border px-4 py-1.5 rounded">Cancel</button>
      </div>
    </form>
  );
}
