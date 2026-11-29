"use client";

import { trpc } from "@/lib/trpc";
import { useToast } from "@/components/ui/toast";
import { SkeletonTable } from "@/components/ui/skeleton";
import { useRevalidateAll } from "@/lib/use-wall-paths";
import { MenuForm } from "./MenuForm";

export default function MenuPage() {
  const toast = useToast();
  const revalidateAll = useRevalidateAll();
  const menu = trpc.menu.get.useQuery();
  const categories = trpc.categories.list.useQuery();
  const save = trpc.menu.save.useMutation();

  async function handleSave(next: Parameters<typeof save.mutateAsync>[0]) {
    try {
      await save.mutateAsync(next);
    } catch (e) {
      toast(e instanceof Error ? e.message : "The menu did not save. Check your connection and press Save menu again.", "error");
      throw e;
    }
    await revalidateAll();
    toast("Menu saved", "success");
    menu.refetch();
  }

  return (
    <div className="p-4 sm:p-8 max-w-3xl">
      <h1 className="text-2xl font-light mb-2">Menu</h1>
      <p className="text-sm text-muted mb-8">The links at the top of every page of the site.</p>
      {menu.isError || categories.isError ? (
        <p className="text-sm text-neg">
          The menu did not load. Refresh the page; if it keeps failing, check your connection.
        </p>
      ) : !menu.data || !categories.data ? (
        <SkeletonTable rows={4} cols={2} />
      ) : (
        <MenuForm
          initial={menu.data}
          categories={categories.data.map(({ id, title, published }) => ({ id, title, published }))}
          saving={save.isPending}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
