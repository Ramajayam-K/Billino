"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import {
  useEffect,
  useState,
} from "react";
import { useBillnivo } from "@/providers/billnivo-provider";
import type { ProfileThemePreference } from "@/types/profile";

function resolveTheme(preference: ProfileThemePreference) {
  if (preference === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  return preference;
}

function applyTheme(preference: ProfileThemePreference) {
  const resolved = resolveTheme(preference);

  document.documentElement.classList.toggle("dark", resolved === "dark");
  localStorage.setItem("billnivo-theme", preference);
}

export function ProfilePreferences({
  timezone,
}: {
  timezone: string | null;
}) {
  const { addToast } = useBillnivo();

  const [theme, setTheme] = useState<ProfileThemePreference>("system");

  useEffect(() => {
    const saved = localStorage.getItem("billnivo-theme");

    if (saved === "light" || saved === "dark" || saved === "system") {
      setTheme(saved);
    } else {
      setTheme("system");
    }
  }, []);

  useEffect(() => {
    if (theme !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const sync = () => {
      document.documentElement.classList.toggle("dark", media.matches);
    };

    media.addEventListener("change", sync);

    return () => {
      media.removeEventListener("change", sync);
    };
  }, [theme]);

  function choose(preference: ProfileThemePreference) {
    setTheme(preference);
    applyTheme(preference);
    addToast("Theme preference updated.", "success");
  }

  const choices: Array<{
    value: ProfileThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Theme
        </p>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {choices.map((choice) => {
            const Icon = choice.icon;
            const active = theme === choice.value;

            return (
              <button
                key={choice.value}
                type="button"
                onClick={() => choose(choice.value)}
                className={`relative flex h-9 items-center justify-center gap-1.5 rounded-lg border text-[9px] font-semibold transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-violet-300"
                    : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="size-3" />
                {choice.label}
                {active && (
                  <Check className="absolute right-1.5 top-1.5 size-2.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Timezone
        </p>

        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[10px] font-medium dark:border-slate-700 dark:bg-slate-950/30">
          {timezone || "Not configured for this shop"}
        </div>

        <p className="mt-1.5 text-[9px] leading-4 text-slate-400">
          This is the shop timezone and is read-only from My Profile.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[9px] leading-5 text-slate-500 dark:border-slate-700 dark:bg-slate-950/30 dark:text-slate-400">
        Personal language and date-format persistence are not present in the
        inspected database, so Billnivo does not show a fake save control for
        those settings.
      </div>
    </div>
  );
}
