"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";

interface Props {
  idleLabel: string;
  pendingLabel?: string;
  className?: string;
  disabled?: boolean;
}

export function ActionSubmitButton({
  idleLabel,
  pendingLabel = "Saving...",
  className,
  disabled = false,
}: Props) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={className}
    >
      {pending ? (
        <>
          <LoaderCircle className="size-4 animate-spin" />
          {pendingLabel}
        </>
      ) : (
        idleLabel
      )}
    </button>
  );
}
