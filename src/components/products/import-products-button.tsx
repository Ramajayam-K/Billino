"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { importProductsAction } from "@/services/products/mutations";
import {
  ProductButton,
  ProductToast,
  useProductToast,
} from "@/components/products/product-ui";
import { useRouter } from "next/navigation";

export function ImportProductsButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const notification = useProductToast();
  const router = useRouter();

  async function handleFile(file: File) {
    const formData = new FormData();
    formData.set("file", file);

    setLoading(true);

    const result = await importProductsAction(formData);

    setLoading(false);

    if (result.ok) {
      notification.success(result.message);
      router.refresh();
    } else {
      notification.error(result.message);
    }

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];

          if (file) {
            void handleFile(file);
          }
        }}
      />

      <ProductButton
        variant="secondary"
        loading={loading}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="size-3.5" />
        Import Products
      </ProductButton>

      {notification.toast && (
        <ProductToast
          {...notification.toast}
          onClose={notification.clear}
        />
      )}
    </>
  );
}
