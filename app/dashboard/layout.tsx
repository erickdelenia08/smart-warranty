import React from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import Sidebar from "@/components/dashboard/Sidebar";
import AppThemeRoot from "@/components/theme/AppThemeRoot";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  const user = {
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
  };

  return (
    <AppThemeRoot>
      <div className="min-h-screen bg-slate-50 dark:bg-app-page text-slate-800 flex flex-col lg:flex-row antialiased">
        {/* Sidebar Navigation */}
        <Sidebar user={user} />

        {/* Main Content Area */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </AppThemeRoot>
  );
}
