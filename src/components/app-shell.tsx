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

function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl bg-accent text-side shadow-[0_6px_16px_-6px_rgb(233_162_59/0.7)]",
        size === "md" ? "h-10 w-10" : "h-9 w-9"
      )}
    >
      <Bike className={size === "md" ? "h-5 w-5" : "h-[18px] w-[18px]"} strokeWidth={2.2} />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { db, today, syncing, mode, toasts, dismissToast, openAddDelivery, refresh } =
    useRideCare();

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      } else {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => regs.forEach((reg) => reg.unregister()))
          .catch(() => undefined);
        caches?.keys().then((keys) => keys.forEach((key) => caches.delete(key)));
      }
    }
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  const pendingMessagesCount = useMemo(
    () => db.reminders.filter((r) => r.status === "pending" && r.due_date <= today).length,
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
    <div className="flex min-h-dvh flex-col bg-paper text-ink md:flex-row">
      {/* Sidebar: icon rail on tablet, full on laptop */}
      <aside className="fixed inset-y-0 z-30 hidden flex-col bg-side text-[#c3c2da] md:flex md:w-[76px] lg:w-64">
        <div className="flex h-[72px] items-center gap-3 px-[18px] lg:px-6">
          <BrandMark />
          <div className="hidden min-w-0 lg:block">
            <div className="font-display text-[1.15rem] font-semibold leading-none tracking-tight text-white">
              RideCare
            </div>
            <div className="mt-1 truncate text-[11px] text-[#8f8eae]">
              {db.settings.business_name || "Scooty care"}
            </div>
          </div>
        </div>

        <div className="px-3.5 pb-4 pt-2 lg:px-5">
          <Button
            variant="accent"
            className="h-11 w-full px-0 lg:px-4"
            onClick={() => openAddDelivery()}
            aria-label="Add delivery"
          >
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            <span className="hidden lg:inline">Add Delivery</span>
          </Button>
        </div>

        <nav className="flex-1 space-y-1 px-3.5 lg:px-5">
          {navItems.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={cn(
                  "group relative flex h-11 items-center justify-center rounded-xl text-sm font-semibold transition-colors lg:justify-between lg:px-3.5",
                  active
                    ? "bg-white/[0.09] text-white"
                    : "text-[#a3a2c0] hover:bg-white/[0.05] hover:text-white"
                )}
              >
                {active && (
                  <span className="absolute -left-3.5 top-2.5 h-6 w-1 rounded-r-full bg-accent lg:-left-5" />
                )}
                <span className="flex items-center gap-3">
                  <span className="relative">
                    <Icon
                      className={cn("h-[18px] w-[18px]", active ? "text-accent" : "")}
                      strokeWidth={2}
                    />
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-side lg:hidden">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="hidden lg:inline">{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="hidden h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-side tabular-nums lg:inline-flex">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 px-3.5 pb-5 lg:px-5">
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 text-xs font-semibold text-white hover:bg-white/5"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Install app</span>
            </button>
          )}
          <div className="flex items-center justify-center gap-2 rounded-xl bg-white/[0.05] px-2.5 py-2.5 lg:justify-between">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  mode === "supabase" ? "bg-emerald-400" : "bg-accent"
                )}
              />
              <span className="hidden truncate text-[11px] font-semibold text-[#c3c2da] lg:inline">
                {mode === "supabase" ? "Live sync" : "Demo data"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => refresh()}
              title="Sync now"
              className="-my-1.5 -mr-1.5 hidden h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[#8f8eae] hover:text-white lg:flex"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin text-accent")} />
            </button>
          </div>
          {mode === "supabase" && (
            <button
              type="button"
              onClick={handleSignOut}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#a3a2c0] hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Sign out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-line/70 bg-paper/90 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2.5">
          <BrandMark size="sm" />
          <div className="min-w-0">
            <div className="font-display text-[1.05rem] font-semibold leading-none tracking-tight text-ink">
              RideCare
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[10px] font-semibold text-muted">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  mode === "supabase" ? "bg-emerald-500" : "bg-accent"
                )}
              />
              {mode === "supabase" ? "Live sync" : "Demo data"}
            </div>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          {installPrompt && (
            <Button variant="outline" size="sm" onClick={handleInstall} className="h-11 w-11 px-0">
              <Download className="h-4 w-4" />
            </Button>
          )}
          <Button size="sm" onClick={() => openAddDelivery()}>
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            Delivery
          </Button>
        </div>
      </header>

      <main className="min-w-0 flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-12 md:pl-[76px] lg:pl-64">
        <div className="mx-auto max-w-6xl pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-6 sm:px-7 sm:py-9 lg:px-10">{children}</div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed inset-x-[max(0.75rem,env(safe-area-inset-left))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 grid h-16 grid-cols-4 rounded-2xl bg-side/95 p-1.5 shadow-lift backdrop-blur md:hidden"
      >
        {navItems.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 rounded-xl text-[10.5px] font-semibold transition-colors",
                active ? "bg-white/10 text-white" : "text-[#9d9cbb]"
              )}
            >
              <div className="relative">
                <Icon className={cn("h-5 w-5", active && "text-accent")} strokeWidth={2} />
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-side tabular-nums">
                    {item.badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <AddDeliveryDialog />

      {toasts.length > 0 && (
        <div className="pointer-events-none fixed right-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 flex w-[calc(100%-24px)] max-w-sm flex-col gap-2 md:bottom-6 md:right-6 md:top-auto">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={cn(
                "rise-in pointer-events-auto flex items-start gap-3 rounded-2xl border bg-surface p-3.5 shadow-lift",
                toast.variant === "error" ? "border-rose-200" : "border-line"
              )}
            >
              <CheckCircle2
                className={cn(
                  "mt-0.5 h-[18px] w-[18px] shrink-0",
                  toast.variant === "error" ? "text-rose-600" : "text-emerald-600"
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-bold text-ink">{toast.title}</div>
                {toast.description && (
                  <div className="mt-0.5 text-xs leading-snug text-muted">
                    {toast.description}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="cursor-pointer rounded p-0.5 text-faint hover:text-ink"
                aria-label="Dismiss"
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
