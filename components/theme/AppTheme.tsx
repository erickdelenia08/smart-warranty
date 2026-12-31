"use client";

import React, { createContext, useContext, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  THEME_COOKIE,
  type ThemePreference,
} from "./app-theme";

const AppThemeContext = createContext<{
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
} | null>(null);

function saveThemeCookie(theme: ThemePreference) {
  const oneYear = 60 * 60 * 24 * 365;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${oneYear}; samesite=lax`;
}

/**
 * Pembungkus portal penghuni dan dashboard. Palet gelapnya ada di
 * app/globals.css (.app-theme) dan aktif lewat atribut data-app-theme.
 */
export function AppThemeProvider({
  initialTheme,
  children,
}: {
  initialTheme: ThemePreference;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState(initialTheme);

  const setTheme = (next: ThemePreference) => {
    setThemeState(next);
    saveThemeCookie(next);
  };

  return (
    <AppThemeContext.Provider value={{ theme, setTheme }}>
      <div data-app-theme={theme} className="app-theme flex-1 w-full">
        {children}
      </div>
    </AppThemeContext.Provider>
  );
}

const THEME_OPTIONS = [
  { value: "auto", label: "Otomatis", Icon: Monitor },
  { value: "light", label: "Terang", Icon: Sun },
  { value: "dark", label: "Gelap", Icon: Moon },
] as const;

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const context = useContext(AppThemeContext);
  if (!context) return null;
  const { theme, setTheme } = context;

  return (
    <div
      role="group"
      aria-label="Pilih tampilan"
      className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100"
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const isSelected = theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => setTheme(value)}
            className={`flex items-center justify-center rounded-lg font-medium transition-colors cursor-pointer ${
              compact
                ? "flex-col gap-0.5 py-1.5 text-xs"
                : "min-h-11 gap-1.5 text-sm"
            } ${
              isSelected
                ? "bg-slate-900 text-white"
                : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeCard() {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5">
      <h2 className="text-lg font-medium text-slate-900">
        Tampilan
      </h2>
      <p className="text-base text-slate-600 mt-1 mb-4">
        Otomatis mengikuti pengaturan HP Anda
      </p>
      <ThemeSwitcher />
    </section>
  );
}
