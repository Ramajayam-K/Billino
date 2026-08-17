"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load inventory" reset={reset} />;
}
