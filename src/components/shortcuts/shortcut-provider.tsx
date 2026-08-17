"use client";

import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthIdentity } from "@/components/auth/auth-provider";
import { ShortcutHelpDialog } from "@/components/shortcuts/shortcut-help-dialog";
import { BILLNIVO_SHORTCUTS } from "@/lib/shortcuts";
import { visibleNavigation } from "@/lib/app-navigation";

function editableTarget(target: EventTarget | null) {
  const node = target as HTMLElement | null;
  if (!node) return false;
  return node.tagName === "INPUT" || node.tagName === "TEXTAREA" || node.tagName === "SELECT" || node.isContentEditable;
}

function visible(element: HTMLElement) {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
}

function clickByLabels(labels: RegExp[]) {
  const explicit = document.querySelector<HTMLElement>("[data-shortcut-action]:not([disabled])");
  if (explicit && visible(explicit)) {
    const action = explicit.dataset.shortcutAction;
    if (labels.some((regex) => regex.test(action ?? ""))) {
      explicit.click();
      return true;
    }
  }

  const candidates = Array.from(document.querySelectorAll<HTMLElement>("button:not([disabled]),a[href]"));
  const match = candidates.find((element) => visible(element) && labels.some((regex) => regex.test((element.textContent ?? "").trim())));
  if (!match) return false;
  match.click();
  return true;
}

function moduleShortcut(event: KeyboardEvent) {
  if (!event.altKey) return null;
  const match = event.code.match(/^Digit([1-9])$/);
  const digit = match?.[1];
  if (!digit) return null;
  const keys = event.shiftKey ? ["Alt", "Shift", digit] : ["Alt", digit];
  return BILLNIVO_SHORTCUTS.find((item) => item.href && item.keys.join("+") === keys.join("+")) ?? null;
}

export function ShortcutProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const identity = useAuthIdentity();
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const openHelp = () => setHelpOpen(true);
    window.addEventListener("billnivo:open-shortcuts", openHelp);
    return () => window.removeEventListener("billnivo:open-shortcuts", openHelp);
  }, []);

  useEffect(() => {
    const navigation = visibleNavigation(identity);

    const handler = (event: KeyboardEvent) => {
      const primaryModifier = event.ctrlKey || event.metaKey;

      if (primaryModifier && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[data-global-search]")?.focus();
        return;
      }

      if (primaryModifier && event.shiftKey && event.code === "Slash") {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }

      if (primaryModifier && event.key === "Enter") {
        event.preventDefault();
        const submit = Array.from(document.querySelectorAll<HTMLButtonElement>('button[type="submit"]:not([disabled])')).find(visible);
        if (submit) submit.click();
        else document.querySelector<HTMLFormElement>("form")?.requestSubmit();
        return;
      }

      if (!editableTarget(event.target) && primaryModifier && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        clickByLabels([/^create\b/i, /^add\b/i, /^new\b/i, /^\+\s*(create|add|new)\b/i]);
        return;
      }

      if (!editableTarget(event.target) && primaryModifier && event.shiftKey && event.key.toLowerCase() === "e") {
        event.preventDefault();
        clickByLabels([/^edit\b/i, /^update\b/i]);
        return;
      }

      if (!editableTarget(event.target) && primaryModifier && event.shiftKey && event.key === "Delete") {
        event.preventDefault();
        clickByLabels([/^delete\b/i, /^archive\b/i]);
        return;
      }

      if (!editableTarget(event.target)) {
        const shortcut = moduleShortcut(event);
        if (shortcut?.href && navigation.some((item) => item.href === shortcut.href)) {
          event.preventDefault();
          router.push(shortcut.href);
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [identity, router]);

  return <>{children}<ShortcutHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} /></>;
}
