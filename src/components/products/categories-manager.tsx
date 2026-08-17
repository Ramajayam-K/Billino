"use client";

import {
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/ui/confirm-provider";
import { useMemo, useState, useTransition } from "react";
import type { CategoryRecord } from "@/types/product";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/services/products/mutations";
import {
  ProductButton,
  ProductInput,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";

export function CategoriesManager({
  categories,
}: {
  categories: CategoryRecord[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pending, startTransition] = useTransition();
  const notification = useProductToast();
  const confirm = useConfirm();

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) return categories;

    return categories.filter(
      (category) =>
        category.name.toLowerCase().includes(search) ||
        category.description?.toLowerCase().includes(search),
    );
  }, [categories, query]);

  function clearEditor() {
    setAdding(false);
    setEditing(null);
    setName("");
    setDescription("");
  }

  function beginAdd() {
    setEditing(null);
    setAdding(true);
    setName("");
    setDescription("");
  }

  function beginEdit(category: CategoryRecord) {
    setAdding(false);
    setEditing(category);
    setName(category.name);
    setDescription(category.description ?? "");
  }

  function save() {
    startTransition(async () => {
      try {
        const result = editing ? await updateCategoryAction(editing.id, name, description, editing.is_active) : await createCategoryAction(name, description);
        if (result.ok) { notification.success(result.message); clearEditor(); router.refresh(); }
        else notification.error(result.message || "Something went wrong. Please try again.");
      } catch (error) {
        console.error("Category save failed", error);
        notification.error("Something went wrong. Please try again.");
      }
    });
  }

  async function remove(category: CategoryRecord) {
    const accepted = await confirm({
      title: "Delete Category?",
      description: `Delete category "${category.name}"? Categories currently in use will be archived.`,
      confirmLabel: "Delete / Archive",
      tone: "danger",
    });

    if (!accepted) return;

    startTransition(async () => {
      const result = await deleteCategoryAction(category.id);

      if (result.ok) {
        notification.success(result.message);
        router.refresh();
      } else {
        notification.error(result.message);
      }
    });
  }

  return (
    <>
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1d2b]">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold">Manage Categories</h2>
            <p className="mt-1 text-[10px] text-slate-400">
              Organize products into reusable categories.
            </p>
          </div>

          <ProductButton className="sm:ml-auto" onClick={beginAdd}>
            <Plus className="size-3.5" />
            Add Category
          </ProductButton>
        </div>

        {(adding || editing) && (
          <div className="grid gap-2 border-b border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/5 sm:grid-cols-[1fr_2fr_auto]">
            <ProductInput
              placeholder="Category name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />

            <ProductInput
              placeholder="Description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <div className="flex gap-2">
              <ProductButton loading={pending} onClick={save}>
                <Check className="size-3.5" />
                Save
              </ProductButton>

              <ProductButton
                variant="secondary"
                onClick={clearEditor}
                disabled={pending}
              >
                <X className="size-3.5" />
              </ProductButton>
            </div>
          </div>
        )}

        <div className="border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
            <ProductInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search categories..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                {[
                  "Category Name",
                  "Description",
                  "Product Count",
                  "Status",
                  "Edit",
                  "Delete",
                ].map((item) => (
                  <th
                    key={item}
                    className="px-4 py-3 text-left text-[10px] font-semibold text-slate-500"
                  >
                    {item}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filtered.map((category) => (
                <tr
                  key={category.id}
                  className="border-b border-slate-100 text-xs last:border-none dark:border-slate-800"
                >
                  <td className="px-4 py-3 font-medium">
                    {category.name}
                  </td>

                  <td className="px-4 py-3 text-slate-500">
                    {category.description || "—"}
                  </td>

                  <td className="px-4 py-3">
                    {category.product_count ?? 0}
                  </td>

                  <td className="px-4 py-3">
                    <span
                      className={
                        category.is_active
                          ? "rounded bg-emerald-50 px-2 py-1 text-[10px] text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : "rounded bg-slate-100 px-2 py-1 text-[10px] text-slate-500 dark:bg-slate-800"
                      }
                    >
                      {category.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      onClick={() => beginEdit(category)}
                      className="text-indigo-500"
                    >
                      <Pencil className="size-4" />
                    </button>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      disabled={pending}
                      onClick={() => remove(category)}
                      className="text-red-500 disabled:opacity-50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs text-slate-400"
                  >
                    No categories found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
