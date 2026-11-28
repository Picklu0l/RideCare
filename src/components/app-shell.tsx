"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bike,
  CheckCircle2,
  Download,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Plus,
  RefreshCw,
  Settings,
  Users,
  X,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { AddDeliveryDialog } from "@/components/add-delivery-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    db,
    today,
    syncing,
    mode,
    toasts,
    dismissToast,
    openAddDeliveryForCustomer,
    refresh,
  } = useRideCare();

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  const pendingMessagesCount = useMemo(
    () =>
      db.reminders.filter((r) => r.status === "pending" && r.due_date <= today).length,
    [db.reminders, today]
  );

  if (pathname === "/login") {
    return <>{children}</>;
  }

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard, match: (p: string) => p === "/" },
    {
      href: "/customers",
      label: "Customers",
      icon: Users,
      match: (p: string) => p.startsWith("/customers"),
    },
    {
      href: "/messages",
      label: "Messages",
      icon: MessageSquareText,
      badge: pendingMessagesCount,
      match: (p: string) => p.startsWith("/messages"),
    },
    {
      href: "/settings",
      label: "Settings",
      icon: Settings,
      match: (p: string) => p.startsWith("/settings"),
    },
  ];

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleSignOut = async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-slate-50 text-slate-900">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden md:flex md:w-52 lg:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-white z-30">
        <div className="flex items-center gap-2.5 px-4 lg:px-5 h-16 border-b border-slate-100">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
            <Bike className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900 truncate">
              RideCare
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {db.settings.business_name || "Scooty Care"}
            </div>
          </div>
        </div>

        <div className="p-3 lg:p-4">
          <Button
            className="w-full justify-center"
            onClick={() => openAddDeliveryForCustomer()}
          >
            <Plus className="h-4 w-4" />
            Add Delivery
          </Button>
        </div>

        <nav className="flex-1 px-2.5 lg:px-3 space-y-1">
          {navItems.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-teal-700" : "text-slate-400"
                    )}
                  />
                  {item.label}
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-teal-700 px-1.5 text-[11px] font-semibold text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 lg:p-4 border-t border-slate-100 space-y-2.5">
          {installPrompt && (
            <Button variant="outline" size="sm" className="w-full" onClick={handleInstall}>
              <Download className="h-3.5 w-3.5" />
              Install App
            </Button>
          )}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 border border-slate-200/70">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  mode === "supabase" ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              <span className="text-[11px] font-medium text-slate-600 truncate">
                {mode === "supabase" ? "Live Sync" : "Local Demo Mode"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => refresh()}
              title="Sync now"
              className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin text-teal-700")} />
            </button>
          </div>
          {mode === "supabase" && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-slate-600"
              onClick={handleSignOut}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          )}
        </div>
      </aside>

      {/* Mobile Sticky Header */}
      <header className="md:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-3 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Bike className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900 leading-tight truncate">
              RideCare
            </div>
            <div className="flex items-center gap-1 text-[10px] text-slate-500 leading-tight">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  mode === "supabase" ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              <span>{mode === "supabase" ? "Live Sync" : "Demo Seed"}</span>
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          {installPrompt && (
            <Button variant="outline" size="sm" onClick={handleInstall} className="h-8 px-2">
              <Download className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => openAddDeliveryForCustomer()}
            className="h-8 px-2.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Delivery
          </Button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-52 lg:pl-60 min-w-0 pb-20 md:pb-8">
        <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 h-16 px-1 grid grid-cols-4"
      >
        {navItems.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                active ? "text-teal-700" : "text-slate-500 hover:text-slate-900"
              )}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] h-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-bold text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Add Delivery Global Modal */}
      <AddDeliveryDialog />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-3 md:top-auto md:bottom-5 md:right-5 z-50 flex flex-col gap-2 w-[calc(100%-24px)] max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white p-3.5 shadow-lg",
                toast.variant === "error"
                  ? "border-rose-200 bg-rose-50/95 text-rose-950"
                  : toast.variant === "success"
                  ? "border-teal-200 bg-white text-slate-900"
                  : "border-slate-200 text-slate-900"
              )}
            >
              <CheckCircle2
                className={cn(
                  "h-4 w-4 shrink-0 mt-0.5",
                  toast.variant === "error" ? "text-rose-600" : "text-teal-700"
                )}
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold">{toast.title}</div>
                {toast.description && (
                  <div className="text-xs text-slate-600 mt-0.5 leading-snug">
                    {toast.description}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
