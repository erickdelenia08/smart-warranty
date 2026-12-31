export type ThemePreference = "auto" | "light" | "dark";

export const THEME_COOKIE = "sw_theme";

export function parseTheme(
  value: string | null | undefined
): ThemePreference {
  return value === "light" || value === "dark" ? value : "auto";
}
