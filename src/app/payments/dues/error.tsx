"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ModuleErrorState title="Unable to load receivables and payables" reset={reset} />;
}
