"use client";

import { ReactNode, useState } from "react";
import { usePathname } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { AccessNotice } from "@/components/layout/access-notice";
import { ShortcutProvider } from "@/components/shortcuts/shortcut-provider";
import { ToastViewport } from "@/components/ui/toast";

function usesInternalShell(pathname: string) {
  return !(
    pathname === "/login" ||
    pathname === "/reset-password" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/invoice-share/")
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!usesInternalShell(pathname)) {
    return (
      <>
        {children}
        <ToastViewport />
      </>
    );
  }

  return (
    <ShortcutProvider>
    <div className="min-h-screen overflow-x-clip bg-[#f8fafc] text-slate-900 dark:bg-[#081722] dark:text-slate-100">
      <Sidebar mobileOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} />

      <main className="min-h-screen min-w-0 overflow-x-clip pb-[calc(3.75rem+env(safe-area-inset-bottom))] pt-14 lg:pb-0 lg:pl-[142px]">
        {children}
      </main>

      <MobileBottomNav />
      <AccessNotice />
      <ToastViewport />
    </div>
    </ShortcutProvider>
  );
}
