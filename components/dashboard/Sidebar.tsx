"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  ClipboardList,
  Cpu,
  QrCode,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  User,
} from "lucide-react";
import { ThemeSwitcher } from "@/components/theme/AppTheme";

interface SidebarProps {
  user: {
    name?: string | null;
    email?: string | null;
    role?: "DEVELOPER" | "TEKNISI";
  };
}

export default function Sidebar({ user }: SidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user.role || "DEVELOPER";
  const isTeknisi = role === "TEKNISI";

  const navItems = [
    {
      label: "Ringkasan",
      href: "/dashboard",
      icon: LayoutDashboard,
      exact: true,
      hidden: false,
    },
    {
      label: "Laporan kerusakan",
      href: "/dashboard/reports",
      icon: ClipboardList,
      exact: false,
      hidden: false,
    },
    {
      label: "Monitoring sensor",
      href: "/dashboard/iot",
      icon: Cpu,
      exact: false,
      hidden: isTeknisi, // Sembunyikan jika role TEKNISI
    },
    {
      label: "Unit dan stiker QR",
      href: "/dashboard/units",
      icon: QrCode,
      exact: false,
      hidden: isTeknisi, // Sembunyikan jika role TEKNISI
    },
  ];

  const visibleNavItems = navItems.filter((item) => !item.hidden);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-medium text-slate-900">
              Smart Warranty
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Pengelola perumahan
            </p>
          </div>
        </div>

        {/* Close button for mobile */}
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 h-11 rounded-lg text-base transition-colors cursor-pointer ${
                isActive
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? "text-emerald-600" : "text-slate-400"
                }`}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Info & Logout Button */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <div className="mb-4">
          <ThemeSwitcher compact />
        </div>
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-ui font-medium text-slate-900 truncate">
              {user.name || "User Portal"}
            </p>
            <div className="flex items-center gap-2 mt-1">
              <span
                className="text-xs text-slate-500"
              >
                {isTeknisi ? "Teknisi" : "Developer"}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await signOut({ redirect: false });
            window.location.assign("/login");
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-ui font-medium text-slate-700 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Navbar with hamburger */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="text-ui font-medium text-slate-900">
              Smart Warranty
            </span>
          </div>
        </div>

        <span
          className="text-xs text-slate-500"
        >
          {isTeknisi ? "Teknisi" : "Developer"}
        </span>
      </div>

      {/* Desktop Sidebar (Fixed) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop & Panel */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-xs flex-1 z-10 animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
