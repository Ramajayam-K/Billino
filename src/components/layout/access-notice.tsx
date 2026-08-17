"use client";

import { useEffect } from "react";
import { useBillnivo } from "@/providers/billnivo-provider";

export function AccessNotice() {
  const { addToast } = useBillnivo();

  useEffect(() => {
    const url = new URL(window.location.href);
    const denied = url.searchParams.get("accessDenied");
    if (!denied) return;

    addToast(
      "Access not available",
      "error",
      `You do not have permission to view ${denied}. Ask your shop Owner or Admin if you need access.`,
    );

    url.searchParams.delete("accessDenied");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [addToast]);

  return null;
}
