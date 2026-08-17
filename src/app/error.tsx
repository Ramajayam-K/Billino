"use client";

import { ModuleErrorState } from "@/components/ui/module-error-state";
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <ModuleErrorState reset={reset} />; }
