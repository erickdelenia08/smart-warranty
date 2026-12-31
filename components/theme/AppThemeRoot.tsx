import React from "react";
import { cookies } from "next/headers";
import { AppThemeProvider } from "./AppTheme";
import { parseTheme, THEME_COOKIE } from "./app-theme";

// Tema dibaca di server agar halaman tidak berkedip terang saat pertama dibuka
export default async function AppThemeRoot({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const initialTheme = parseTheme(cookieStore.get(THEME_COOKIE)?.value);

  return (
    <AppThemeProvider initialTheme={initialTheme}>{children}</AppThemeProvider>
  );
}
