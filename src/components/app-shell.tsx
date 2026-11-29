"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bike,
  CheckCircle2,
  Download,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Plus,
  Settings,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { clearOfflineCache, useRideCare } from "@/components/ridecare-provider";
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

function formatSyncTime(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

const loadAddDeliveryDialog = () =>
  import("@/components/add-delivery-dialog").then((m) => m.AddDeliveryDialog);

const AddDeliveryDialog = dynamic(loadAddDeliveryDialog, { ssr: false });

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    db,
    today,
    mode,
    isOffline,
    usingCachedData,
    lastSyncedAt,
    toasts,
    dismissToast,
    openAddDelivery,
    addDeliveryOpen,
  } = useRideCare();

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
    const handleWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "auth-required") {
        clearOfflineCache();
        router.replace("/login");
      }
    };
    navigator.serviceWorker?.addEventListener("message", handleWorkerMessage);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      navigator.serviceWorker?.removeEventListener("message", handleWorkerMessage);
    };
  }, [router]);

  useEffect(() => {
    const warm = () => {
      void loadAddDeliveryDialog();
      void import("@/lib/push-client").then((m) => m.resyncPush());
    };
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(warm, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const pendingMessagesCount = useMemo(
    () => db.reminders.filter((r) => r.status === "pending" && r.due_date <= today).length,
    [db.reminders, today]
  );

  if (pathname === "/login") {
    return <>{children}</>;
  }

  const navItems = [
    {
      href: "/",
      label: "Dashboard",
      mobileLabel: "Home",
      icon: LayoutDashboard,
      match: (p: string) => p === "/",
    },
    {
      href: "/customers",
      label: "Customers",
      mobileLabel: "Customers",
      icon: Users,
      match: (p: string) => p.startsWith("/customers"),
    },
    {
      href: "/messages",
      label: "Messages",
      mobileLabel: "Messages",
      icon: MessageSquareText,
      badge: pendingMessagesCount,
      match: (p: string) => p.startsWith("/messages"),
    },
    {
      href: "/reports",
      label: "Reports",
      mobileLabel: "Reports",
      icon: BarChart3,
      match: (p: string) => p.startsWith("/reports"),
    },
  ];

  const isSettingsActive = pathname.startsWith("/settings");

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleSignOut = async () => {
    clearOfflineCache();
    if (!isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink md:flex-row print:bg-white">
      {/* Sidebar: icon rail on tablet, full on laptop */}
      <aside className="no-print fixed inset-y-0 z-30 hidden flex-col bg-side text-[#c3c2da] md:flex md:w-[76px] lg:w-64 print:hidden">
        <div className="flex h-[72px] items-center gap-3 px-[18px] lg:px-6">
          <BrandMark />
          <div className="hidden min-w-0 lg:block">
            <div className="font-display text-[1.15rem] font-semibold leading-none tracking-tight text-white">
              RideCare
            </div>
            <div className="mt-1 truncate text-[11px] text-[#9b9ab6]">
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

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3.5 lg:px-5">
          {navItems.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-11 items-center justify-center rounded-xl text-sm font-semibold transition-colors lg:justify-between lg:px-3.5",
                  active
                    ? "bg-white/[0.09] text-white"
                    : "text-[#b2b1cc] hover:bg-white/[0.05] hover:text-white"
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
                  isOffline
                    ? "bg-amber-400"
                    : mode === "supabase"
                    ? "bg-emerald-400"
                    : "bg-accent"
                )}
              />
              <span className="hidden truncate text-[11px] font-semibold text-[#c3c2da] lg:inline">
                {isOffline ? "Offline" : mode === "supabase" ? "Live sync" : "Demo data"}
              </span>
            </div>
          </div>
          {mode === "supabase" && (
            <button
              type="button"
              onClick={handleSignOut}
              className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[#b2b1cc] hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Sign out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="no-print sticky top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-line/70 bg-paper/90 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur md:hidden print:hidden">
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
                  isOffline
                    ? "bg-amber-500"
                    : mode === "supabase"
                    ? "bg-emerald-500"
                    : "bg-accent"
                )}
              />
              {isOffline ? "Offline" : mode === "supabase" ? "Live sync" : "Demo data"}
            </div>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          {installPrompt && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleInstall}
              aria-label="Install app"
              className="h-11 w-11 px-0"
            >
              <Download className="h-4 w-4" />
            </Button>
          )}
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            aria-current={isSettingsActive ? "page" : undefined}
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-colors",
              isSettingsActive
                ? "border-brand/30 bg-brand-soft text-brand"
                : "border-line bg-surface text-muted hover:bg-paper hover:text-ink"
            )}
          >
            <Settings className="h-[18px] w-[18px]" strokeWidth={2} />
          </Link>
          <Button size="sm" onClick={() => openAddDelivery()}>
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            Delivery
          </Button>
        </div>
      </header>

      <main className="min-w-0 flex-1 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-12 md:pl-[76px] lg:pl-64 print:p-0 print:pb-0">
        {/* Desktop top utility bar */}
        <header className="no-print sticky top-0 z-20 hidden h-14 items-center justify-end border-b border-line/60 bg-paper/85 px-7 backdrop-blur md:flex lg:px-10 print:hidden">
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            aria-current={isSettingsActive ? "page" : undefined}
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-colors",
              isSettingsActive
                ? "border-brand/30 bg-brand-soft text-brand"
                : "border-line bg-surface text-muted hover:bg-paper hover:text-ink"
            )}
          >
            <Settings className="h-[18px] w-[18px]" strokeWidth={2} />
          </Link>
        </header>
        <div className="mx-auto max-w-6xl py-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-7 sm:py-7 lg:px-10 print:max-w-none print:p-0">
          {(isOffline || usingCachedData) && (
            <div
              role="status"
              className="no-print mb-5 flex items-start gap-3 rounded-2xl border border-amber-300/80 bg-accent-soft px-4 py-3 text-[13px] font-semibold text-accent-ink print:hidden"
            >
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span>
                  {isOffline
                    ? "You are offline. Showing your last synced snapshot (read-only until connected)."
                    : "Could not reach the server. Showing your last saved snapshot."}
                </span>
                {lastSyncedAt && (
                  <span className="ml-1.5 font-normal opacity-85">
                    Last synced {formatSyncTime(lastSyncedAt)} IST.
                  </span>
                )}
              </div>
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="no-print fixed inset-x-[max(0.5rem,env(safe-area-inset-left))] bottom-[max(0.65rem,env(safe-area-inset-bottom))] z-30 grid h-16 grid-cols-4 rounded-2xl bg-side/95 p-1 shadow-lift backdrop-blur md:hidden print:hidden"
      >
        {navItems.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-colors",
                active ? "bg-white/10 text-white" : "text-[#b2b1cc]"
              )}
            >
              <div className="relative">
                <Icon className={cn("h-[18px] w-[18px]", active && "text-accent")} strokeWidth={2} />
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-side tabular-nums">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>

      {addDeliveryOpen && <AddDeliveryDialog />}

      {toasts.length > 0 && (
        <div className="no-print pointer-events-none fixed right-3 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 flex w-[calc(100%-24px)] max-w-sm flex-col gap-2 md:bottom-6 md:right-6 md:top-auto print:hidden">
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
