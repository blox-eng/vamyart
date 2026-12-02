"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useToast } from "@/components/ui/toast";
import { SkeletonTable } from "@/components/ui/skeleton";
import { useRevalidateAround } from "@/lib/use-wall-paths";
import { wallPath } from "@vamy/db/site-menu";

const KIND_LABEL = { painting: "Paintings", photograph: "Photographs" } as const;

export default function CategoriesPage() {
  const toast = useToast();
  const { before, after } = useRevalidateAround();
  const { data: rows, refetch, isLoading, isError } = trpc.categories.list.useQuery();

  const fail = (fallback: string) => (e: { message: string }) => toast(e.message || fallback, "error");
  const done = (message: string) => async (_data: unknown, _vars: unknown, wasPublic: string[] | null | undefined) => {
    await after(wasPublic ?? null);
    refetch();
    toast(message, "success");
  };

  const create = trpc.categories.create.useMutation({
    onMutate: before,
    onSuccess: done("Category created"),
    onError: fail("The category was not created. Check the name and try again."),
  });
  const update = trpc.categories.update.useMutation({
    onMutate: before,
    onSuccess: done("Category saved"),
    onError: fail("The category was not saved. Try again."),
  });
  const del = trpc.categories.delete.useMutation({
    onMutate: before,
    onSuccess: done("Category deleted"),
    onError: fail("The category was not deleted. Try again."),
  });

  const [editId, setEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState<"painting" | "photograph">("painting");

  async function saveEdit(slugLocked: boolean) {
    if (!editId) return;
    try {
      await update.mutateAsync({ id: editId, title: editTitle, ...(slugLocked ? {} : { slug: editSlug }) });
      setEditId(null);
    } catch {
      // the toast already says what to fix
    }
  }

  async function handleDelete(id: string) {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      return;
    }
    try {
      await del.mutateAsync({ id });
    } catch {
      // the toast carries the server's message
    }
    setConfirmDelete(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await create.mutateAsync({ title: newTitle, kind: newKind });
      setNewTitle("");
    } catch {
      // the toast already says what to fix
    }
  }

  return (
    <div className="p-4 sm:p-8 max-w-3xl">
      <h1 className="text-2xl font-light mb-2">Categories</h1>
      <p className="text-sm text-muted mb-8">
        Each category is a wall on the site. A category is hidden until you switch it on.
      </p>

      {isError ? (
        <p className="text-sm text-neg mb-10">Categories did not load. Refresh the page; if it keeps failing, check your connection.</p>
      ) : isLoading ? (
        <SkeletonTable rows={3} cols={4} />
      ) : (
        <div className="mb-10 border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted uppercase tracking-wide border-b">
                <th className="p-3 font-normal">Name</th>
                <th className="p-3 font-normal">Address</th>
                <th className="p-3 font-normal">Pieces</th>
                <th className="p-3 font-normal">Shown</th>
                <th className="p-3 font-normal"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((c) => {
                const slugLocked = c.slug === "gallery";
                const shownLocked = slugLocked && c.published;
                const editing = editId === c.id;
                const acting = update.isPending && update.variables?.id === c.id;
                return (
                  <tr key={c.id} className="border-b last:border-b-0 align-top">
                    <td className="p-3">
                      {editing ? (
                        <input aria-label="Name" className="w-full border px-3 py-2 rounded text-sm min-h-11" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                      ) : (
                        <>
                          <p>{c.title}</p>
                          <p className="text-xs text-faint">{KIND_LABEL[c.kind]}</p>
                        </>
                      )}
                    </td>
                    <td className="p-3">
                      {editing ? (
                        <>
                          <input
                            aria-label="Address"
                            className="w-full border px-3 py-2 rounded text-sm min-h-11 disabled:opacity-50"
                            value={slugLocked ? c.slug : editSlug}
                            disabled={slugLocked}
                            onChange={(e) => setEditSlug(e.target.value)}
                          />
                          {slugLocked && <p className="text-xs text-muted mt-1">Piece pages live under /gallery/, so this address stays.</p>}
                        </>
                      ) : (
                        <span className="text-muted">{wallPath(c.slug)}</span>
                      )}
                    </td>
                    <td className="p-3">
                      {c.pieceCount}
                      {c.deletedCount > 0 && <span className="block text-xs text-faint">{c.deletedCount} in trash</span>}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={c.published}
                        aria-label={`${c.title} shown on the site`}
                        onClick={() => update.mutate({ id: c.id, published: !c.published })}
                        disabled={acting || shownLocked}
                        className={`px-3 min-h-11 inline-flex items-center rounded text-xs font-medium disabled:opacity-50 ${c.published ? "bg-accent-wash text-accent" : "bg-wall text-muted"}`}
                      >
                        {c.published ? "Shown" : "Hidden"}
                      </button>
                      {shownLocked && <p className="text-xs text-muted mt-1 max-w-48">Paintings stays shown, because /gallery/ and every piece page depend on it.</p>}
                    </td>
                    <td className="p-3">
                      <div className="flex gap-2 justify-end flex-wrap">
                        {editing ? (
                          <>
                            <button type="button" onClick={() => saveEdit(slugLocked)} disabled={update.isPending} className="bg-ink text-paper px-3 min-h-11 inline-flex items-center rounded text-xs disabled:opacity-50">Save</button>
                            <button type="button" onClick={() => setEditId(null)} className="border px-3 min-h-11 inline-flex items-center rounded text-xs">Cancel</button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => { setEditId(c.id); setEditTitle(c.title); setEditSlug(c.slug); }} className="border px-3 min-h-11 inline-flex items-center rounded text-xs">Edit</button>
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              disabled={del.isPending && del.variables?.id === c.id}
                              className={`px-3 min-h-11 inline-flex items-center rounded text-xs disabled:opacity-50 ${confirmDelete === c.id ? "bg-neg text-paper" : "border text-neg"}`}
                            >
                              {confirmDelete === c.id ? "Confirm delete" : "Delete"}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows?.length === 0 && (
                <tr><td colSpan={5} className="p-3 text-faint">No categories yet. Create one below.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="text-lg font-light mb-4">Create category</h2>
      <form onSubmit={handleCreate} className="border rounded-lg p-4 space-y-3">
        <input className="w-full border px-3 py-2 rounded text-sm min-h-11" placeholder="Category name" aria-label="Category name" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
        <div>
          <label htmlFor="new-kind" className="block text-xs text-muted mb-1">Kind (cannot be changed later)</label>
          <select id="new-kind" className="border px-3 py-2 rounded text-sm min-h-11 bg-paper" value={newKind} onChange={(e) => setNewKind(e.target.value as "painting" | "photograph")}>
            <option value="painting">Paintings</option>
            <option value="photograph">Photographs</option>
          </select>
        </div>
        <button type="submit" disabled={create.isPending} className="bg-ink text-paper px-4 min-h-11 inline-flex items-center rounded text-sm disabled:opacity-50">
          {create.isPending ? "Creating…" : "Create category"}
        </button>
      </form>
    </div>
  );
}
