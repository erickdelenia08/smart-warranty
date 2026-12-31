import React from "react";
import AppThemeRoot from "@/components/theme/AppThemeRoot";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppThemeRoot>{children}</AppThemeRoot>;
}
