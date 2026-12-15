"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { THEME_COLOR, THEME_COOKIE, type Theme } from "@/lib/theme";
import { cn } from "@/lib/ui";

const OPTIONS: { value: Theme; label: string; short?: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "Match device", short: "Auto", Icon: Monitor },
];

/** Applies a theme at once (html[data-theme]) and remembers it for a year. */
export function applyTheme(theme: Theme) {
  const html = document.documentElement;
  html.dataset.theme = theme;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.remove();
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = dark ? THEME_COLOR.dark : THEME_COLOR.light;
  document.head.appendChild(meta);
}

export function ThemeSwitcher({ initial, showLabels = false, className }: { initial: Theme; showLabels?: boolean; className?: string }) {
  const [theme, setTheme] = useState<Theme>(initial);
  return (
    <div role="radiogroup" aria-label="Colour theme" className={cn("flex rounded-[var(--radius-control)] border border-rule bg-inset p-0.5", className)} data-testid="theme-switcher">
      {OPTIONS.map(({ value, label, short, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          onClick={() => {
            setTheme(value);
            applyTheme(value);
          }}
          className={cn(
            "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[3px] text-xs",
            theme === value ? "bg-sheet font-medium text-ink shadow-[0_0_0_1px_var(--rule)]" : "text-ink-3 hover:text-ink",
          )}
        >
          <Icon size={14} aria-hidden />
          {showLabels && <span>{short ?? label}</span>}
        </button>
      ))}
    </div>
  );
}
