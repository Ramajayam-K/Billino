"use client";

import {
  Search,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  ProductSearchResult,
} from "@/types/supplier-purchase";
import {
  ModuleInput,
} from "@/components/supplier-purchases/module-ui";
import {
  money,
  quantity,
} from "@/lib/money";

export function ProductSearch({
  onSelect,
}: {
  onSelect: (
    product: ProductSearchResult,
  ) => void;
}) {
  const [query, setQuery] =
    useState("");
  const [results, setResults] =
    useState<ProductSearchResult[]>(
      [],
    );
  const [loading, setLoading] =
    useState(false);
  const controllerRef =
    useRef<AbortController | null>(
      null,
    );

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const timeout =
      window.setTimeout(
        async () => {
          controllerRef.current?.abort();

          const controller =
            new AbortController();

          controllerRef.current =
            controller;

          setLoading(true);

          try {
            const response =
              await fetch(
                `/api/purchases/products?q=${encodeURIComponent(
                  query.trim(),
                )}`,
                {
                  signal:
                    controller.signal,
                },
              );

            const json =
              (await response.json()) as {
                products?: ProductSearchResult[];
              };

            setResults(
              json.products ?? [],
            );
          } catch (error) {
            if (
              !(
                error instanceof DOMException &&
                error.name ===
                  "AbortError"
              )
            ) {
              setResults([]);
            }
          } finally {
            setLoading(false);
          }
        },
        300,
      );

    return () => {
      window.clearTimeout(timeout);
    };
  }, [query]);

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 z-10 size-3.5 -translate-y-1/2 text-slate-400" />

      <ModuleInput
        value={query}
        onChange={(event) =>
          setQuery(event.target.value)
        }
        placeholder="Search product by name / SKU / barcode"
        className="pl-9 pr-8"
      />

      {query && (
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setResults([]);
          }}
          className="absolute right-2.5 top-1/2 -translate-y-1/2"
        >
          <X className="size-3.5 text-slate-400" />
        </button>
      )}

      {(results.length > 0 ||
        loading) && (
        <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {loading && (
            <div className="px-3 py-3 text-xs text-slate-400">
              Searching products...
            </div>
          )}

          {results.map(
            (product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => {
                  onSelect(product);
                  setQuery("");
                  setResults([]);
                }}
                className="flex w-full items-center justify-between gap-4 border-b border-slate-100 px-3 py-2.5 text-left last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <div>
                  <p className="text-xs font-medium">
                    {product.name}
                  </p>

                  <p className="mt-0.5 text-[9px] text-slate-400">
                    SKU:{" "}
                    {product.sku ||
                      "—"}{" "}
                    · Stock:{" "}
                    {quantity(
                      product.current_stock,
                    )}{" "}
                    {product.unit_name ||
                      ""}
                  </p>
                </div>

                <span className="whitespace-nowrap text-[10px] font-medium">
                  {money(
                    product.purchase_price,
                  )}
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
