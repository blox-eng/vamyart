"use client";

import React, { useState, useMemo } from "react";
import { trpc } from "../../../lib/trpc";
import { useToast } from "@/components/ui/toast";
import { SkeletonTable } from "@/components/ui/skeleton";
import { pieceRevalidatePaths } from "@/lib/revalidate-paths";
import { useRevalidateFor } from "@/lib/use-wall-paths";
import { pieceLabel } from "@/lib/piece-label";
import { createClient } from "@/lib/supabase/client";
import { NewPieceForm } from "./NewPieceForm";
import { EditPiecePanel } from "./EditPiecePanel";
import { resizeImageForUpload } from "@/lib/image/resize";
import { IssueCertificateDialog } from "@/components/certificate/IssueCertificateDialog";

type VariantDraft = {
  name: string;
  price: string;
  stock: string;
  available: boolean;
  isOriginal: boolean;
  medium: string;
  dimensions: string;
};

type ProductDraft = {
  name: string;
  description: string;
  active: boolean;
};

type NewVariantForm = { productId: string; name: string; price: string; stock: string; isOriginal: boolean };
type NewProductForm = { artworkId: string; productType: string; name: string; description: string };

export default function ArtworksPage() {
  const toast = useToast();
  const { data: collectionList } = trpc.collections.list.useQuery();
  const collectionSlugs = (collectionList ?? []).map((c) => c.slug);
  const revalidateFor = useRevalidateFor();

  const { data: productList, refetch, isLoading: productsLoading } = trpc.products.listAll.useQuery();
  const { data: artworkList, refetch: refetchArtworks } = trpc.artworks.list.useQuery();
  const { data: shippingMethodsList, isLoading: shippingMethodsLoading } = trpc.shippingMethods.list.useQuery();
  const setFeatured = trpc.products.setFeatured.useMutation({
    onSuccess: async () => {
      await revalidateFor((walls) => pieceRevalidatePaths(null, collectionSlugs, walls));
      refetch();
      toast("featured updated", "success");
    },
    onError: () => toast("failed to update featured", "error"),
  });

  const updateShipping = trpc.products.updateShippingMethod.useMutation({
    onSuccess: () => { refetch(); toast("shipping updated", "success"); },
    onError: () => toast("failed to update shipping", "error"),
  });

  const reorder = trpc.artworks.reorder.useMutation({
    onSuccess: async () => { await revalidateFor((walls) => pieceRevalidatePaths(null, collectionSlugs, walls)); refetchArtworks(); toast("Order updated", "success"); },
    onError: () => toast("Failed to reorder", "error"),
  });

  const utils = trpc.useUtils();

  const updateVariant = trpc.products.updateVariant.useMutation({
    onSuccess: async (_, vars) => {
      const editedProduct = (productList ?? []).find((p) =>
        p.variants.some((v: any) => v.id === vars.id)
      );
      const slug = editedProduct?.artwork?.slug;
      await revalidateFor((walls) => pieceRevalidatePaths(slug ?? null, collectionSlugs, walls));
      refetch();
      toast("variant updated", "success");
    },
    onError: () => toast("failed to update variant", "error"),
  });
  const deleteVariant = trpc.products.deleteVariant.useMutation({
    onSuccess: () => { refetch(); toast("variant deleted", "success"); },
    onError: (e) => toast(e.message || "failed to delete variant", "error"),
  });
  const setVariantAvailable = trpc.products.setVariantAvailable.useMutation({
    onSuccess: (v) => { refetch(); toast(v.available ? "Shown in store" : "Hidden from store", "success"); },
    onError: (e) => toast(e.message || "failed to update visibility", "error"),
  });
  const setVariantSold = trpc.products.setVariantSold.useMutation({
    onSuccess: async (v) => {
      const editedProduct = (productList ?? []).find((p) =>
        p.variants.some((vv: any) => vv.id === v.id)
      );
      const slug = editedProduct?.artwork?.slug;
      await revalidateFor((walls) => pieceRevalidatePaths(slug ?? null, collectionSlugs, walls));
      refetch();
      toast(v.soldAt ? "Marked sold" : "Marked available", "success");
    },
    onError: (e) => toast(e.message || "failed to update sold state", "error"),
  });
  const createVariant = trpc.products.createVariant.useMutation({
    onSuccess: () => { refetch(); toast("variant added", "success"); },
    onError: () => toast("failed to add variant", "error"),
  });
  const updateProduct = trpc.products.updateProduct.useMutation({
    onSuccess: () => { refetch(); toast("product updated", "success"); },
    onError: () => toast("failed to update product", "error"),
  });
  const deleteProduct = trpc.products.deleteProduct.useMutation({
    onSuccess: async () => {
      await revalidateFor((walls) => pieceRevalidatePaths(null, collectionSlugs, walls));
      refetch();
      toast("product deleted", "success");
    },
    onError: () => toast("failed to delete product", "error"),
  });
  const createProduct = trpc.products.createProduct.useMutation({
    onSuccess: async () => {
      await revalidateFor((walls) => pieceRevalidatePaths(null, collectionSlugs, walls));
      refetch();
      toast("product created", "success");
    },
    onError: () => toast("failed to create product", "error"),
  });

  const [selectedArtworkId, setSelectedArtworkId] = useState<string | null>(null);
  const [expandedImages, setExpandedImages] = useState(false);
  const [editingVariant, setEditingVariant] = useState<Record<string, VariantDraft>>({});
  const [editingProduct, setEditingProduct] = useState<Record<string, ProductDraft>>({});
  const [newVariantForm, setNewVariantForm] = useState<NewVariantForm | null>(null);
  const [newProductForm, setNewProductForm] = useState<NewProductForm | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [certFor, setCertFor] = useState<
    | {
        artwork: { id: string; title: string; year: number | null; medium: string | null; dimensions: string | null };
        images: Array<{ storagePath: string; isPrimary: boolean }>;
        print?: { productVariantId: string; defaultEditionSize?: number };
      }
    | null
  >(null);

  const [showTrash, setShowTrash] = useState(false);
  const { data: trashedList, refetch: refetchTrashed } = trpc.artworks.listTrashed.useQuery(undefined, {
    enabled: showTrash,
  });
  const restore = trpc.artworks.restore.useMutation({
    onSuccess: async () => {
      await revalidateFor((walls) => pieceRevalidatePaths(null, collectionSlugs, walls));
      refetchArtworks();
      refetchTrashed();
      toast("Piece restored", "success");
    },
    onError: (e) => toast(e.message || "Failed to restore", "error"),
  });

  const artworkEntries = useMemo(() => {
    const map = new Map<string, { artwork: any; products: any[] }>();
    for (const a of artworkList ?? []) {
      map.set(a.id, { artwork: a, products: [] });
    }
    for (const p of productList ?? []) {
      const key = p.artworkId ?? "none";
      if (!map.has(key)) map.set(key, { artwork: p.artwork, products: [] });
      map.get(key)!.products.push(p);
    }
    return [...map.entries()];
  }, [artworkList, productList]);

  const selectedKey = selectedArtworkId ?? artworkEntries[0]?.[0] ?? null;
  const selectedEntry = artworkEntries.find(([k]) => k === selectedKey);
  const selected = selectedEntry?.[1];

  function moveSelected(direction: -1 | 1) {
    const ids = (artworkList ?? []).map((a) => a.id);
    const i = ids.indexOf(selectedKey ?? "");
    const j = i + direction;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder.mutate({ orderedIds: ids });
  }

  // ── Image gallery ────────────────────────────────────────────────────────────

  const imagesList = trpc.artworkImages.list.useQuery(
    { artworkId: selectedKey! },
    { enabled: !!selectedKey && selectedKey !== "none" }
  );

  const createUploadUrl = trpc.artworkImages.createUploadUrl.useMutation();
  const recordImage = trpc.artworkImages.record.useMutation({
    onSuccess: async () => {
      imagesList.refetch();
      const slug = selected?.artwork?.slug;
      await revalidateFor((walls) => pieceRevalidatePaths(slug ?? null, collectionSlugs, walls));
      toast("Image uploaded", "success");
    },
    // Errors surface through handleImageUpload's try/catch (single toast).
  });
  const [uploading, setUploading] = useState(false);

  const deleteImage = trpc.artworkImages.delete.useMutation({
    onSuccess: async () => {
      imagesList.refetch();
      const slug = selected?.artwork?.slug;
      await revalidateFor((walls) => pieceRevalidatePaths(slug ?? null, collectionSlugs, walls));
      toast("Image deleted", "success");
    },
    onError: (e) => toast(e.message, "error"),
  });

  const setPrimaryImage = trpc.artworkImages.setPrimary.useMutation({
    onSuccess: async () => {
      imagesList.refetch();
      const slug = selected?.artwork?.slug;
      await revalidateFor((walls) => pieceRevalidatePaths(slug ?? null, collectionSlugs, walls));
      toast("Primary image updated", "success");
    },
    onError: (e) => toast(e.message, "error"),
  });

  async function handleImageUpload(file: File) {
    if (!selectedKey || selectedKey === "none") return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Invalid file type (jpg/png/webp only)", "error");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast("File too large (max 25MB)", "error");
      return;
    }
    setUploading(true);
    try {
      // Downscale oversized exports in the browser before upload (fail open to
      // the original if the resize can't run). Format is preserved, so the
      // content type stays within the jpeg|png|webp allowlist.
      let uploadBlob: Blob = file;
      let width: number | null = null;
      let height: number | null = null;
      try {
        ({ blob: uploadBlob, width, height } = await resizeImageForUpload(file));
      } catch {
        uploadBlob = file;
      }
      const contentType = uploadBlob.type as "image/jpeg" | "image/png" | "image/webp";
      // 1. Get a signed URL, then upload bytes straight to Storage (no function
      //    body limit involved). 2. Record the object in the DB.
      const { path, token } = await createUploadUrl.mutateAsync({ artworkId: selectedKey, contentType });
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("artwork-images")
        // One-year cache: the Netlify Image CDN inherits this, so cold transforms
        // of the source stop recurring hourly. Safe because storage keys are
        // content-addressed UUIDs (createUploadUrl mints a fresh one; upsert:false).
        .uploadToSignedUrl(path, token, uploadBlob, { contentType, cacheControl: "31536000" });
      if (error) throw error;
      await recordImage.mutateAsync({ artworkId: selectedKey, storagePath: path, width, height });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  }

  // ── Variant editing ──────────────────────────────────────────────────────────

  function startEditVariant(v: any) {
    const attrs = (v.attributes as Record<string, string>) ?? {};
    setEditingVariant((prev) => ({
      ...prev,
      [v.id]: {
        name: v.name,
        price: String(Number(v.price)),
        stock: String(v.stockQuantity),
        available: v.available,
        isOriginal: v.isOriginal,
        medium: attrs.medium ?? "",
        dimensions: attrs.dimensions ?? "",
      },
    }));
  }

  function cancelEditVariant(id: string) {
    setEditingVariant((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function saveVariant(id: string) {
    const d = editingVariant[id];
    if (!d) return;
    const attributes: Record<string, string> = {};
    if (d.medium) attributes.medium = d.medium;
    if (d.dimensions) attributes.dimensions = d.dimensions;
    updateVariant.mutate(
      { id, name: d.name, price: Number(d.price), stockQuantity: Number(d.stock), available: d.available, isOriginal: d.isOriginal, attributes },
      {
        onSuccess: (result) => {
          cancelEditVariant(id);
          if (result && typeof result === 'object' && 'notified' in result) {
            const n = (result as { notified: number }).notified;
            const f = (result as { failed: number }).failed;
            if (n > 0) {
              toast(`${n} waitlist subscriber${n === 1 ? '' : 's'} notified`, "success");
            }
            if (f > 0) {
              toast(`${f} waitlist email${f === 1 ? '' : 's'} failed — check logs`, "error");
            }
          }
          utils.waitlist.countForVariant.invalidate({ variantId: id });
          utils.waitlist.listForVariant.invalidate({ variantId: id });
        },
      }
    );
  }

  function handleDeleteVariant(id: string) {
    if (confirmDelete === id) {
      deleteVariant.mutate({ id });
      setConfirmDelete(null);
    } else {
      setConfirmDelete(id);
    }
  }

  // ── Product editing ──────────────────────────────────────────────────────────

  function startEditProduct(p: any) {
    setEditingProduct((prev) => ({
      ...prev,
      [p.id]: { name: p.name, description: p.description ?? "", active: p.active },
    }));
  }

  function cancelEditProduct(id: string) {
    setEditingProduct((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function saveProduct(id: string) {
    const d = editingProduct[id];
    if (!d) return;
    updateProduct.mutate(
      { id, name: d.name, description: d.description || undefined, active: d.active },
      { onSuccess: () => cancelEditProduct(id) }
    );
  }

  function handleDeleteProduct(id: string) {
    if (confirmDelete === id) {
      deleteProduct.mutate({ id });
      setConfirmDelete(null);
    } else {
      setConfirmDelete(id);
    }
  }

  // ── New variant ──────────────────────────────────────────────────────────────

  function submitNewVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!newVariantForm) return;
    createVariant.mutate(
      {
        productId: newVariantForm.productId,
        name: newVariantForm.name,
        price: Number(newVariantForm.price),
        stockQuantity: Number(newVariantForm.stock),
        isOriginal: newVariantForm.isOriginal,
      },
      { onSuccess: () => setNewVariantForm(null) }
    );
  }

  // ── New product ──────────────────────────────────────────────────────────────

  function submitNewProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!newProductForm) return;
    createProduct.mutate(
      {
        artworkId: newProductForm.artworkId,
        productType: newProductForm.productType,
        name: newProductForm.name,
        description: newProductForm.description || undefined,
      },
      { onSuccess: () => setNewProductForm(null) }
    );
  }

  return (
    <div className="p-4 sm:p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-light mb-8">Pieces</h1>

      <NewPieceForm onCreated={(id) => { refetchArtworks(); setSelectedArtworkId(id); }} />

      {/* Artwork dropdown */}
      {artworkEntries.length > 0 && (
        <div className="mb-8">
          <label className="block text-xs text-muted uppercase tracking-wide mb-2">
            Select artwork
          </label>
          <select
            value={selectedKey ?? ""}
            onChange={(e) => {
              setSelectedArtworkId(e.target.value);
              setNewVariantForm(null);
              setNewProductForm(null);
              setConfirmDelete(null);
              setExpandedImages(false);
            }}
            className="border rounded-lg px-4 py-2 text-sm bg-field shadow-sm focus:outline-none focus:ring-1 focus:ring-accent"
          >
            {artworkEntries.map(([key, { artwork }]) => (
              <option key={key} value={key}>
                {artwork
                  ? pieceLabel(artwork.title ?? artwork.slug, artwork.collectionIds ?? [], collectionList ?? [])
                  : key.slice(0, 8)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => moveSelected(-1)} className="ml-2 text-sm border px-3 py-2 rounded" title="Move earlier">↑</button>
          <button type="button" onClick={() => moveSelected(1)} className="text-sm border px-3 py-2 rounded" title="Move later">↓</button>
        </div>
      )}

      {selected?.artwork && selectedKey !== "none" && (
        <EditPiecePanel
          artwork={selected.artwork}
          primaryImageAlt={
            imagesList.data?.length ? (imagesList.data.find((i) => i.isPrimary) ?? imagesList.data[0]).altText : undefined
          }
          onChanged={() => { refetchArtworks(); refetch(); }}
          onDeleted={() => { setSelectedArtworkId(null); refetchArtworks(); refetch(); }}
        />
      )}

      {/* Image Gallery */}
      {selectedKey && selectedKey !== "none" && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={() => setExpandedImages(!expandedImages)}
              className="text-xs text-muted hover:text-ink flex items-center gap-1"
            >
              <span className="transform transition-transform" style={{ display: 'inline-block', transform: expandedImages ? 'rotate(90deg)' : 'none' }}>▶</span>
              Images ({imagesList.data?.length ?? 0})
            </button>
            {selected?.artwork && (
              <button
                type="button"
                onClick={() =>
                  setCertFor({
                    artwork: {
                      id: selected.artwork.id,
                      title: selected.artwork.title,
                      year: selected.artwork.year,
                      medium: selected.artwork.medium,
                      dimensions: selected.artwork.dimensions,
                    },
                    images: imagesList.data ?? [],
                  })
                }
                className="text-xs border px-3 py-2 rounded hover:bg-hover"
              >
                Issue certificate
              </button>
            )}
          </div>
          {expandedImages && (
            <div className="bg-field border rounded-lg p-4 space-y-4">
              {/* Upload zone */}
              <label className="flex items-center justify-center border-2 border-dashed border-hair rounded-lg p-6 cursor-pointer hover:border-hair transition-colors">
                <input
                  type="file"
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file);
                    e.target.value = "";
                  }}
                />
                <span className="text-sm text-faint">
                  {uploading ? "Uploading..." : "Click to upload image (jpg/png/webp, max 25MB)"}
                </span>
              </label>

              {/* Image grid */}
              {imagesList.isLoading && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="aspect-square bg-wall animate-pulse rounded" />
                  ))}
                </div>
              )}
              {!imagesList.isLoading && (imagesList.data?.length ?? 0) > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {imagesList.data?.map((img) => (
                    <div key={img.id} className="relative group rounded overflow-hidden bg-wall">
                      <img
                        src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/artwork-images/${img.storagePath}`}
                        alt={img.altText || "Artwork image"}
                        className="w-full aspect-square object-cover"
                      />
                      {img.isPrimary && (
                        <span className="absolute top-1 left-1 bg-warn/10 text-warn text-xs px-1.5 py-0.5 rounded">
                          ★ Primary
                        </span>
                      )}
                      <div className="absolute inset-0 bg-ink/60 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        {!img.isPrimary && (
                          <button
                            onClick={() => setPrimaryImage.mutate({ id: img.id })}
                            className="text-xs bg-field/20 text-paper px-2 py-1 rounded hover:bg-field/40"
                          >
                            ★ Set Primary
                          </button>
                        )}
                        <button
                          onClick={() => deleteImage.mutate({ id: img.id })}
                          className="text-xs bg-neg/80 text-paper px-2 py-1 rounded hover:bg-neg"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!productsLoading && artworkEntries.length === 0 && (
        <p className="text-faint text-sm text-center py-12">No artworks or products yet.</p>
      )}

      {/* Products */}
      {productsLoading ? (
        <SkeletonTable rows={5} cols={4} />
      ) : (
      <div className="space-y-6">
        {selected?.products.map((p) => {
          const pe = editingProduct[p.id];
          return (
            <div key={p.id} className="bg-field border rounded-lg overflow-hidden">
              {/* Product header */}
              <div className="px-6 py-4 border-b bg-paper">
                {pe ? (
                  <div className="flex items-start gap-3 flex-wrap">
                    <div className="flex-1 min-w-0 space-y-2">
                      <input
                        className="border rounded px-2 py-1 text-sm w-full max-w-sm"
                        value={pe.name}
                        onChange={(e) =>
                          setEditingProduct((prev) => ({
                            ...prev,
                            [p.id]: { ...pe, name: e.target.value },
                          }))
                        }
                        placeholder="Product name"
                      />
                      <input
                        className="border rounded px-2 py-1 text-xs w-full max-w-sm text-muted"
                        value={pe.description}
                        onChange={(e) =>
                          setEditingProduct((prev) => ({
                            ...prev,
                            [p.id]: { ...pe, description: e.target.value },
                          }))
                        }
                        placeholder="Description (optional)"
                      />
                      <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pe.active}
                          onChange={(e) =>
                            setEditingProduct((prev) => ({
                              ...prev,
                              [p.id]: { ...pe, active: e.target.checked },
                            }))
                          }
                        />
                        Active (visible on site)
                      </label>
                    </div>
                    <div className="flex gap-2 mt-1">
                      <button
                        onClick={() => saveProduct(p.id)}
                        disabled={updateProduct.isPending}
                        className="text-xs bg-ink text-paper px-3 py-1 rounded disabled:opacity-50"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => cancelEditProduct(p.id)}
                        className="text-xs border px-3 py-1 rounded"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{p.name}</p>
                        <button
                          onClick={() => setFeatured.mutate({ productId: p.id, featured: !p.featured })}
                          disabled={setFeatured.isPending}
                          className={`text-xs px-2 py-0.5 rounded disabled:opacity-50 ${
                            p.featured
                              ? "bg-warn/10 text-warn"
                              : "bg-wall text-muted hover:bg-hover"
                          }`}
                        >
                          {p.featured ? "\u2605 Featured" : "Feature"}
                        </button>
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        {p.variants.length} variant{p.variants.length !== 1 ? "s" : ""}
                        {!p.active && (
                          <span className="ml-2 text-warn font-medium">· hidden</span>
                        )}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs text-muted">Shipping:</span>
                        <select
                          className="text-xs border rounded px-2 py-1"
                          value={p.shippingMethodId ?? ""}
                          onChange={async (e) => {
                            await updateShipping.mutateAsync({
                              productId: p.id,
                              shippingMethodId: e.target.value || null,
                            });
                          }}
                        >
                          <option value="">— use default —</option>
                          {shippingMethodsLoading && <option disabled>Loading shipping methods…</option>}
                          {(shippingMethodsList ?? []).map((sm) => (
                            <option key={sm.id} value={sm.id}>{sm.name} ({sm.type})</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => startEditProduct(p)}
                        className="text-xs border px-3 py-1 rounded hover:bg-hover"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(p.id)}
                        disabled={deleteProduct.isPending}
                        className={`text-xs px-3 py-1 rounded disabled:opacity-50 ${
                          confirmDelete === p.id
                            ? "bg-neg text-paper"
                            : "border text-neg hover:bg-neg/10"
                        }`}
                      >
                        {confirmDelete === p.id ? "Confirm delete" : "Delete"}
                      </button>
                      {confirmDelete === p.id && (
                        <button
                          onClick={() => setConfirmDelete(null)}
                          className="text-xs border px-3 py-1 rounded"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Variants table */}
              <div className="px-6 py-4">
                <table className="hidden lg:table w-full text-sm mb-4">
                  <thead>
                    <tr className="text-left text-xs text-muted uppercase tracking-wide border-b">
                      <th className="pb-2 pr-3">Variant</th>
                      <th className="pb-2 pr-3">Price</th>
                      <th className="pb-2 pr-3">Stock</th>
                      <th className="pb-2 pr-3" title="Hidden variants don't appear on the piece page at all. Out-of-stock is still shown with a Notify-me. Sold hides the price and shows 'Sold' (used for one-of-a-kind originals).">Shown in store</th>
                      <th className="pb-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.variants.map((v: any) => {
                      const ve = editingVariant[v.id];
                      if (ve) {
                        return (
                          <React.Fragment key={v.id}>
                          <tr className="border-b last:border-0 bg-accent-wash">
                            <td className="py-2 pr-3">
                              <input
                                className="border rounded px-2 py-1 text-xs w-32"
                                value={ve.name}
                                onChange={(e) =>
                                  setEditingVariant((prev) => ({
                                    ...prev,
                                    [v.id]: { ...ve, name: e.target.value },
                                  }))
                                }
                              />
                            </td>
                            <td className="py-2 pr-3">
                              <div className="flex items-center gap-1">
                                <span className="text-xs text-faint">€</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  className="border rounded px-2 py-1 text-xs w-20"
                                  value={ve.price}
                                  onChange={(e) =>
                                    setEditingVariant((prev) => ({
                                      ...prev,
                                      [v.id]: { ...ve, price: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                            </td>
                            <td className="py-2 pr-3">
                              <input
                                type="number"
                                min="0"
                                className="border rounded px-2 py-1 text-xs w-16"
                                value={ve.stock}
                                onChange={(e) =>
                                  setEditingVariant((prev) => ({
                                    ...prev,
                                    [v.id]: { ...ve, stock: e.target.value },
                                  }))
                                }
                              />
                            </td>
                            <td className="py-2 pr-3">
                              <div className="flex flex-col gap-1">
                                <input
                                  type="checkbox"
                                  checked={ve.available}
                                  onChange={(e) =>
                                    setEditingVariant((prev) => ({
                                      ...prev,
                                      [v.id]: { ...ve, available: e.target.checked },
                                    }))
                                  }
                                  className="cursor-pointer"
                                />
                                <label className="flex items-center gap-1 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={ve.isOriginal}
                                    onChange={(e) =>
                                      setEditingVariant((prev) => ({
                                        ...prev,
                                        [v.id]: { ...ve, isOriginal: e.target.checked },
                                      }))
                                    }
                                  />
                                  One-of-a-kind original
                                </label>
                              </div>
                            </td>
                            <td className="py-2">
                              <div className="flex gap-1">
                                <button
                                  onClick={() => saveVariant(v.id)}
                                  disabled={updateVariant.isPending}
                                  className="text-xs bg-ink text-paper px-2 py-1 rounded disabled:opacity-50"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => cancelEditVariant(v.id)}
                                  className="text-xs border px-2 py-1 rounded"
                                >
                                  ✕
                                </button>
                              </div>
                            </td>
                          </tr>
                          <tr className="border-b last:border-0 bg-accent-wash">
                            <td colSpan={5} className="py-2 px-3">
                              <div className="flex gap-3 items-center">
                                <div>
                                  <label className="block text-xs text-muted mb-0.5">Medium</label>
                                  <input
                                    className="border rounded px-2 py-1 text-xs w-40"
                                    value={ve.medium}
                                    onChange={(e) =>
                                      setEditingVariant((prev) => ({
                                        ...prev,
                                        [v.id]: { ...ve, medium: e.target.value },
                                      }))
                                    }
                                    placeholder="e.g. Giclée on Hahnemühle"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-muted mb-0.5">Dimensions</label>
                                  <input
                                    className="border rounded px-2 py-1 text-xs w-40"
                                    value={ve.dimensions}
                                    onChange={(e) =>
                                      setEditingVariant((prev) => ({
                                        ...prev,
                                        [v.id]: { ...ve, dimensions: e.target.value },
                                      }))
                                    }
                                    placeholder="e.g. 30 × 40 cm"
                                  />
                                </div>
                              </div>
                            </td>
                          </tr>
                          </React.Fragment>
                        );
                      }

                      return (
                        <tr key={v.id} className="border-b last:border-0 hover:bg-hover group">
                          <td className="py-2 pr-3">{v.name}</td>
                          <td className="py-2 pr-3">€{Number(v.price).toLocaleString()}</td>
                          <td className="py-2 pr-3">
                            {v.stockQuantity}
                            {v.soldAt || (v.isOriginal && v.stockQuantity <= 0) ? (
                              <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-neg/10 text-neg">Sold</span>
                            ) : (
                              <WaitlistBadge variantId={v.id} />
                            )}
                          </td>
                          <td className="py-2 pr-3">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setVariantAvailable.mutate({ id: v.id, available: !v.available })}
                                disabled={setVariantAvailable.isPending}
                                title={v.available ? "Visible to customers — click to hide" : "Hidden from customers — click to show"}
                                className={`px-2 py-0.5 rounded text-xs disabled:opacity-50 ${
                                  v.available
                                    ? "bg-accent-wash text-accent hover:bg-accent/20"
                                    : "bg-hair text-muted hover:bg-hover"
                                }`}
                              >
                                {v.available ? "Visible" : "Hidden"}
                              </button>
                              <button
                                onClick={() => setVariantSold.mutate({ id: v.id, sold: !v.soldAt })}
                                disabled={setVariantSold.isPending}
                                title={v.soldAt ? "Marked sold — click to relist" : "Mark as sold"}
                                className={`text-xs px-2 py-1 rounded ${
                                  v.soldAt ? "bg-neg/10 text-neg hover:bg-neg/20" : "bg-wall text-muted hover:bg-hover"
                                }`}
                              >
                                {v.soldAt ? "Sold" : "Mark sold"}
                              </button>
                            </div>
                          </td>
                          <td className="py-2">
                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {p.productType === "print" && selected?.artwork && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCertFor({
                                      artwork: {
                                        id: selected.artwork.id,
                                        title: selected.artwork.title,
                                        year: selected.artwork.year,
                                        medium: selected.artwork.medium,
                                        dimensions: selected.artwork.dimensions,
                                      },
                                      images: imagesList.data ?? [],
                                      print: { productVariantId: v.id },
                                    })
                                  }
                                  className="text-xs border px-2 py-1 rounded hover:bg-hover"
                                >
                                  Issue edition certificate
                                </button>
                              )}
                              <button
                                onClick={() => startEditVariant(v)}
                                className="text-xs border px-2 py-1 rounded hover:bg-hover"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteVariant(v.id)}
                                disabled={deleteVariant.isPending}
                                className={`text-xs px-2 py-1 rounded disabled:opacity-50 ${
                                  confirmDelete === v.id
                                    ? "bg-neg text-paper"
                                    : "border text-neg hover:bg-neg/10"
                                }`}
                              >
                                {confirmDelete === v.id ? "Confirm" : "Delete"}
                              </button>
                              {confirmDelete === v.id && (
                                <button
                                  onClick={() => setConfirmDelete(null)}
                                  className="text-xs border px-2 py-1 rounded"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Mobile variant cards */}
                <div className="lg:hidden space-y-3 mb-4">
                  {p.variants.map((v: any) => {
                    const ve = editingVariant[v.id];
                    if (ve) {
                      return (
                        <div key={v.id} className="border rounded-lg p-3 bg-accent-wash space-y-2">
                          <div>
                            <label className="block text-xs text-muted mb-0.5">Name</label>
                            <input
                              className="border rounded px-2 py-1.5 text-sm w-full"
                              value={ve.name}
                              onChange={(e) => setEditingVariant((prev) => ({ ...prev, [v.id]: { ...ve, name: e.target.value } }))}
                            />
                          </div>
                          <div className="flex gap-2">
                            <div className="flex-1">
                              <label className="block text-xs text-muted mb-0.5">Price (€)</label>
                              <input
                                type="number" min="0" step="0.01"
                                className="border rounded px-2 py-1.5 text-sm w-full"
                                value={ve.price}
                                onChange={(e) => setEditingVariant((prev) => ({ ...prev, [v.id]: { ...ve, price: e.target.value } }))}
                              />
                            </div>
                            <div className="flex-1">
                              <label className="block text-xs text-muted mb-0.5">Stock</label>
                              <input
                                type="number" min="0"
                                className="border rounded px-2 py-1.5 text-sm w-full"
                                value={ve.stock}
                                onChange={(e) => setEditingVariant((prev) => ({ ...prev, [v.id]: { ...ve, stock: e.target.value } }))}
                              />
                            </div>
                          </div>
                          <label className="flex items-center gap-2 text-xs text-muted">
                            <input
                              type="checkbox"
                              checked={ve.available}
                              onChange={(e) => setEditingVariant((prev) => ({ ...prev, [v.id]: { ...ve, available: e.target.checked } }))}
                            />
                            Shown in store
                          </label>
                          <label className="flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={ve.isOriginal}
                              onChange={(e) =>
                                setEditingVariant((prev) => ({
                                  ...prev,
                                  [v.id]: { ...ve, isOriginal: e.target.checked },
                                }))
                              }
                            />
                            One-of-a-kind original
                          </label>
                          <div>
                            <label className="block text-xs text-muted mb-0.5">Medium</label>
                            <input
                              className="border rounded px-2 py-1.5 text-sm w-full"
                              value={ve.medium}
                              onChange={(e) => setEditingVariant((prev) => ({ ...prev, [v.id]: { ...ve, medium: e.target.value } }))}
                              placeholder="e.g. Giclée on Hahnemühle"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-muted mb-0.5">Dimensions</label>
                            <input
                              className="border rounded px-2 py-1.5 text-sm w-full"
                              value={ve.dimensions}
                              onChange={(e) => setEditingVariant((prev) => ({ ...prev, [v.id]: { ...ve, dimensions: e.target.value } }))}
                              placeholder="e.g. 30 × 40 cm"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => saveVariant(v.id)} disabled={updateVariant.isPending} className="text-xs bg-ink text-paper px-3 py-2 rounded disabled:opacity-50">Save</button>
                            <button onClick={() => cancelEditVariant(v.id)} className="text-xs border px-3 py-2 rounded">Cancel</button>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={v.id} className="border rounded-lg p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-sm">{v.name}</p>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setVariantAvailable.mutate({ id: v.id, available: !v.available })}
                              disabled={setVariantAvailable.isPending}
                              title={v.available ? "Visible to customers — click to hide" : "Hidden from customers — click to show"}
                              className={`px-2 py-1 rounded text-xs disabled:opacity-50 ${
                                v.available ? "bg-accent-wash text-accent hover:bg-accent/20" : "bg-hair text-muted hover:bg-hover"
                              }`}
                            >
                              {v.available ? "Visible" : "Hidden"}
                            </button>
                            <button
                              onClick={() => setVariantSold.mutate({ id: v.id, sold: !v.soldAt })}
                              disabled={setVariantSold.isPending}
                              title={v.soldAt ? "Marked sold — click to relist" : "Mark as sold"}
                              className={`text-xs px-2 py-1 rounded ${
                                v.soldAt ? "bg-neg/10 text-neg hover:bg-neg/20" : "bg-wall text-muted hover:bg-hover"
                              }`}
                            >
                              {v.soldAt ? "Sold" : "Mark sold"}
                            </button>
                          </div>
                        </div>
                        <div className="flex justify-between text-sm text-muted">
                          <span>€{Number(v.price).toLocaleString()}</span>
                          <span className="flex items-center">
                            Stock: {v.stockQuantity}
                            {v.soldAt || (v.isOriginal && v.stockQuantity <= 0) ? (
                              <span className="ml-1 text-xs px-1.5 py-0.5 rounded bg-neg/10 text-neg">Sold</span>
                            ) : (
                              <WaitlistBadge variantId={v.id} />
                            )}
                          </span>
                        </div>
                        <div className="flex gap-2 pt-1 flex-wrap">
                          {p.productType === "print" && selected?.artwork && (
                            <button
                              type="button"
                              onClick={() =>
                                setCertFor({
                                  artwork: {
                                    id: selected.artwork.id,
                                    title: selected.artwork.title,
                                    year: selected.artwork.year,
                                    medium: selected.artwork.medium,
                                    dimensions: selected.artwork.dimensions,
                                  },
                                  images: imagesList.data ?? [],
                                  print: { productVariantId: v.id },
                                })
                              }
                              className="text-xs border px-3 py-2 rounded hover:bg-hover"
                            >
                              Issue edition certificate
                            </button>
                          )}
                          <button onClick={() => startEditVariant(v)} className="text-xs border px-3 py-2 rounded hover:bg-hover">Edit</button>
                          <button
                            onClick={() => handleDeleteVariant(v.id)}
                            disabled={deleteVariant.isPending}
                            className={`text-xs px-3 py-2 rounded disabled:opacity-50 ${
                              confirmDelete === v.id ? "bg-neg text-paper" : "border text-neg hover:bg-neg/10"
                            }`}
                          >
                            {confirmDelete === v.id ? "Confirm" : "Delete"}
                          </button>
                          {confirmDelete === v.id && (
                            <button onClick={() => setConfirmDelete(null)} className="text-xs border px-3 py-2 rounded">✕</button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add variant form */}
                {newVariantForm && newVariantForm.productId === p.id ? (
                  <form onSubmit={submitNewVariant} className="flex gap-2 items-end mt-2 flex-wrap">
                    <div>
                      <label className="block text-xs text-muted mb-1">Name</label>
                      <input
                        className="border px-2 py-1 rounded text-xs"
                        placeholder='e.g. "A3 print"'
                        value={newVariantForm.name}
                        onChange={(e) => setNewVariantForm((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-muted mb-1">Price (€)</label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        className="border px-2 py-1 rounded text-xs w-24"
                        value={newVariantForm.price}
                        onChange={(e) => setNewVariantForm((prev) => (prev ? { ...prev, price: e.target.value } : prev))}
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-muted mb-1">Stock</label>
                      <input
                        type="number"
                        min="0"
                        className="border px-2 py-1 rounded text-xs w-16"
                        value={newVariantForm.stock}
                        onChange={(e) => setNewVariantForm((prev) => (prev ? { ...prev, stock: e.target.value } : prev))}
                        required
                      />
                    </div>
                    <label className="flex items-center gap-1 text-xs text-muted pb-1">
                      <input
                        type="checkbox"
                        checked={newVariantForm.isOriginal}
                        onChange={(e) => setNewVariantForm((prev) => (prev ? { ...prev, isOriginal: e.target.checked } : prev))}
                      />
                      One-of-a-kind original
                    </label>
                    <button
                      type="submit"
                      disabled={createVariant.isPending}
                      className="text-xs bg-ink text-paper px-3 py-1 rounded disabled:opacity-50"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewVariantForm(null)}
                      className="text-xs border px-3 py-1 rounded"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    onClick={() =>
                      setNewVariantForm({ productId: p.id, name: "", price: "150", stock: "1", isOriginal: false })
                    }
                    className="text-xs text-muted hover:underline"
                  >
                    + Add variant
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Add product */}
      {selectedKey && selectedKey !== "none" && (
        <div className="mt-6">
          {newProductForm?.artworkId === selectedKey ? (
            <form
              onSubmit={submitNewProduct}
              className="bg-field border rounded-lg p-6 space-y-3"
            >
              <p className="text-sm font-medium text-ink mb-3">New product</p>
              <div className="flex gap-3 flex-wrap">
                <div>
                  <label className="block text-xs text-muted mb-1">Type</label>
                  <select
                    className="border px-2 py-1 rounded text-xs bg-field"
                    value={newProductForm.productType}
                    onChange={(e) =>
                      setNewProductForm({ ...newProductForm, productType: e.target.value })
                    }
                  >
                    <option value="print">Print</option>
                    <option value="original">Original</option>
                    <option value="tote">Tote</option>
                    <option value="sticker">Sticker</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">Name</label>
                  <input
                    className="border px-2 py-1 rounded text-xs w-56"
                    placeholder='e.g. "Whispers — Giclée Print"'
                    value={newProductForm.name}
                    onChange={(e) =>
                      setNewProductForm({ ...newProductForm, name: e.target.value })
                    }
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">Description</label>
                  <input
                    className="border px-2 py-1 rounded text-xs w-56"
                    placeholder="Optional"
                    value={newProductForm.description}
                    onChange={(e) =>
                      setNewProductForm({ ...newProductForm, description: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={createProduct.isPending}
                  className="text-xs bg-ink text-paper px-3 py-1.5 rounded disabled:opacity-50"
                >
                  Create product
                </button>
                <button
                  type="button"
                  onClick={() => setNewProductForm(null)}
                  className="text-xs border px-3 py-1.5 rounded"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={() =>
                setNewProductForm({
                  artworkId: selectedKey,
                  productType: "print",
                  name: "",
                  description: "",
                })
              }
              className="text-sm border border-dashed border-hair rounded-lg px-6 py-3 text-muted hover:border-hair hover:text-ink w-full transition-colors"
            >
              + Add product to this artwork
            </button>
          )}
        </div>
      )}

      <div className="mt-10 border-t pt-6">
        <button
          onClick={() => setShowTrash((s) => !s)}
          className="text-sm text-muted hover:text-ink"
        >
          {showTrash ? "Hide trash" : "Show trash"}
        </button>
        {showTrash && (
          <div className="mt-4 space-y-2">
            {trashedList && trashedList.length === 0 && (
              <p className="text-sm text-faint">Trash is empty.</p>
            )}
            {trashedList?.map((a) => (
              <div key={a.id} className="flex items-center justify-between border rounded px-3 py-2 bg-paper">
                <div className="text-sm">
                  <span className="font-medium text-ink">{a.title}</span>
                  <span className="ml-2 text-faint">/{a.slug}</span>
                </div>
                <button
                  onClick={() => restore.mutate({ id: a.id })}
                  disabled={restore.isPending}
                  className="text-sm px-3 py-1 rounded border text-accent hover:bg-accent-wash disabled:opacity-50"
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {certFor && (
        <IssueCertificateDialog
          open
          onClose={() => setCertFor(null)}
          artwork={certFor.artwork}
          images={certFor.images}
          print={certFor.print}
        />
      )}
    </div>
  );
}

function WaitlistBadge({ variantId }: { variantId: string }) {
  const [open, setOpen] = useState(false);
  const { data } = trpc.waitlist.countForVariant.useQuery({ variantId });
  const list = trpc.waitlist.listForVariant.useQuery(
    { variantId },
    { enabled: open },
  );
  if (!data || data.count === 0) return null;
  return (
    <span className="relative inline-block ml-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-xs bg-wall text-ink hover:bg-hover px-2 py-0.5 rounded"
        title="Show waitlist subscribers"
      >
        {data.count} waiting
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="absolute z-20 left-0 sm:left-auto sm:right-0 mt-1 w-64 sm:w-72 max-w-[calc(100vw-3rem)] bg-field border rounded-lg shadow-lg p-3 text-left">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-ink">Waitlist</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs text-faint hover:text-ink"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            {list.isLoading && <p className="text-xs text-faint">Loading…</p>}
            {!list.isLoading && (list.data?.length ?? 0) === 0 && (
              <p className="text-xs text-faint">No subscribers.</p>
            )}
            {!list.isLoading && (list.data?.length ?? 0) > 0 && (
              <ul className="max-h-64 overflow-y-auto space-y-1">
                {list.data?.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate" title={row.email}>{row.email}</span>
                    {row.notifiedAt ? (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-faint">
                        notified
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-warn">
                        waiting
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </span>
  );
}
