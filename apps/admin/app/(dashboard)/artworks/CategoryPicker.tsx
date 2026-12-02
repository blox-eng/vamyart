import React from "react";
import { categoryButtonLabel, type PieceCategory } from "./piece-category-logic";

export function CategoryPicker({ categories, value, onChange }: {
  categories: PieceCategory[]; value: string | null; onChange: (id: string) => void;
}) {
  return (
    <div>
      <p id="piece-category-label" className="block text-xs text-muted mb-1">Category</p>
      <div role="group" aria-labelledby="piece-category-label" className="flex gap-2 flex-wrap">
        {categories.map((c) => {
          const selected = c.id === value;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(c.id)}
              className={`text-xs px-3 min-h-10 rounded-xs border transition-colors ${selected ? "bg-accent-wash text-accent border-accent" : "text-muted hover:bg-hover"}`}
            >
              {categoryButtonLabel(c)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
