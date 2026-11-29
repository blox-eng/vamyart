import React from "react";
import { EDITION_HINT, sizeLabel } from "./piece-category-logic";

export type PieceFactsValue = { medium: string | null; dimensions: string | null; printProcess: string | null };

export function PieceFacts({ photograph, value, editionText, onChange, onEditionChange }: {
  photograph: boolean; value: PieceFactsValue; editionText: string;
  onChange: (patch: Partial<PieceFactsValue>) => void; onEditionChange: (text: string) => void;
}) {
  return (
    <div className="flex gap-3 flex-wrap">
      {!photograph && (
        <div>
          <label className="block text-xs text-muted mb-1">Medium</label>
          <input className="border px-2 py-1 rounded text-sm w-56" value={value.medium ?? ""}
            onChange={(e) => onChange({ medium: e.target.value })} />
        </div>
      )}
      <div>
        <label className="block text-xs text-muted mb-1">{sizeLabel(photograph)}</label>
        <input className="border px-2 py-1 rounded text-sm w-40" value={value.dimensions ?? ""}
          onChange={(e) => onChange({ dimensions: e.target.value })} />
      </div>
      {photograph && (
        <>
          <div>
            <label className="block text-xs text-muted mb-1">Print</label>
            <input className="border px-2 py-1 rounded text-sm w-56" value={value.printProcess ?? ""}
              onChange={(e) => onChange({ printProcess: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs text-muted mb-1" htmlFor="piece-edition">Edition</label>
            <input id="piece-edition" type="number" min={1} step={1} className="border px-2 py-1 rounded text-sm w-24"
              value={editionText} onChange={(e) => onEditionChange(e.target.value)} aria-describedby="piece-edition-hint" />
            <p id="piece-edition-hint" className="text-xs text-faint mt-1">{EDITION_HINT}</p>
          </div>
        </>
      )}
    </div>
  );
}
