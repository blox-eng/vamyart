"use client";

import React, { useState } from "react";
import { trpc } from "../../../lib/trpc";
import { useToast } from "@/components/ui/toast";
import { useRevalidateFor } from "@/lib/use-wall-paths";
import { NewPieceFormBody, type NewPieceValues } from "./NewPieceFormBody";
import { defaultCategoryId, parseEdition, pieceRefreshPaths, printOrNull } from "./piece-category-logic";

const EMPTY: NewPieceValues = {
  title: "", year: "", medium: "", dimensions: "", printProcess: "", excerpt: "", description: "",
  seoTitle: "", seoDescription: "", status: "available",
  published: false, categoryId: null,
};

export function NewPieceForm({ onCreated }: { onCreated: (id: string) => void }) {
  const toast = useToast();
  const { data: collectionList } = trpc.collections.list.useQuery();
  const collectionSlugs = (collectionList ?? []).map((c) => c.slug);
  const { data: categoryList, isError: categoriesFailed } = trpc.categories.list.useQuery();
  const categories = categoryList ?? [];
  const revalidateFor = useRevalidateFor();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<NewPieceValues>({ ...EMPTY });
  const [editionText, setEditionText] = useState("");

  const create = trpc.artworks.create.useMutation({
    onSuccess: async (a) => {
      await revalidateFor(pieceRefreshPaths(a.slug, collectionSlugs));
      toast("Piece created", "success");
      setOpen(false);
      setForm({ ...EMPTY });
      setEditionText("");
      onCreated(a.id);
    },
    onError: (e) => toast(e.message || "Failed to create piece", "error"),
  });

  const previewSlug = form.title
    .normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['‘’ʼ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  const categoryId = form.categoryId ?? defaultCategoryId(categories);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-sm bg-ink text-paper px-4 py-2 rounded mb-8">
        + New piece
      </button>
    );
  }

  if (categoriesFailed) {
    return (
      <p role="alert" className="text-sm text-neg mb-8">
        Could not load the categories. Reload the page to try again.
      </p>
    );
  }

  const submit = () => {
    const editionSize = parseEdition(editionText);
    if (editionSize === undefined) return toast("Edition must be a whole number, or blank for an open edition", "error");
    create.mutate({
      ...(categoryId ? { categoryId } : {}),
      title: form.title,
      year: form.year ? Number(form.year) : null,
      medium: form.medium || null,
      dimensions: form.dimensions || null,
      printProcess: printOrNull(form.printProcess),
      editionSize,
      excerpt: form.excerpt || null,
      description: form.description || null,
      seoTitle: form.seoTitle || null,
      seoDescription: form.seoDescription || null,
      status: form.status,
      published: form.published,
    });
  };

  return (
    <NewPieceFormBody
      form={form} setForm={setForm} editionText={editionText} setEditionText={setEditionText}
      categories={categories} categoriesReady={categoryList !== undefined} categoryId={categoryId}
      previewSlug={previewSlug} pending={create.isPending} onSubmit={submit} onCancel={() => setOpen(false)}
    />
  );
}
