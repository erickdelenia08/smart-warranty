import React from "react";
import AppThemeRoot from "@/components/theme/AppThemeRoot";

export default function ResidentPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppThemeRoot>{children}</AppThemeRoot>;
}
