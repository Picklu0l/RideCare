"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Landmark,
  MessageSquareText,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, EmptyState, PageHeader } from "@/components/ui/page";
import { computeServiceState } from "@/lib/schedule";
import { REMINDER_TYPE_META, splitBilingualMessage } from "@/lib/templates";
import { LoanProgress } from "@/components/loan-progress";
import { formatRupees } from "@/lib/loan";
import { daysBetween, formatShortDate, parseISODate } from "@/lib/utils";

function formatLongDay(dateStr: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parseISODate(dateStr));
}

function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  icon: React.ReactNode;
  tone: string;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="text-[13px] font-semibold text-muted">{label}</div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          {icon}
        </div>
      </div>
      <div className="mt-3 font-display text-[2.25rem] font-semibold leading-none tracking-tight tabular-nums text-ink">
        {value}
      </div>
      <div className="mt-2 text-xs text-muted">{hint}</div>
    </Card>
  );
}

export default function DashboardPage() {
  const { db, loading, today } = useRideCare();

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );
  const scootyByCustomer = useMemo(
    () => new Map(db.scooties.map((s) => [s.customer_id, s])),
    [db.scooties]
  );
  const scootyMap = useMemo(() => new Map(db.scooties.map((s) => [s.id, s])), [db.scooties]);

  const stats = useMemo(() => {
    const monthPrefix = today.slice(0, 7);
    return {
      customers: db.customers.length,
      deliveriesThisMonth: db.scooties.filter((s) => s.delivery_date.startsWith(monthPrefix))
        .length,
      servicesDue: db.services.filter((s) => {
        if (s.status === "done" || s.status === "paid") return false;
        return daysBetween(today, s.due_date) <= 7;
      }).length,
      emiSoon: db.loans.filter(
        (l) => l.status === "active" && daysBetween(today, l.next_emi_date) <= 3
      ).length,
    };
  }, [db, today]);

  const upcomingEmis = useMemo(
    () =>
      db.loans
        .filter((l) => l.status === "active")
        .sort((a, b) => a.next_emi_date.localeCompare(b.next_emi_date))
        .slice(0, 4),
    [db.loans]
  );

  const emiSoonAmount = useMemo(
    () =>
      db.loans
        .filter((l) => l.status === "active" && daysBetween(today, l.next_emi_date) <= 3)
        .reduce((sum, l) => sum + l.emi_amount, 0),
    [db.loans, today]
  );

  const todaysReminders = useMemo(
    () =>
      db.reminders
        .filter((r) => r.status === "pending" && r.due_date === today)
        .sort((a, b) => a.type.localeCompare(b.type)),
    [db.reminders, today]
  );

  const pendingTotal = useMemo(
    () => db.reminders.filter((r) => r.status === "pending" && r.due_date <= today).length,
    [db.reminders, today]
  );

  const groupCounts = useMemo(() => {
    const counts = { service: 0, emi: 0, feedback: 0, delivery: 0 };
    for (const r of db.reminders) {
      if (r.status !== "pending" || r.due_date > today) continue;
      counts[REMINDER_TYPE_META[r.type].group] += 1;
    }
    return counts;
  }, [db.reminders, today]);

  const attention = useMemo(() => {
    const items: Array<{
      id: string;
      name: string;
      subtitle: string;
      badge: string;
      variant: BadgeVariant;
      href: string;
      sortDate: string;
    }> = [];

    for (const svc of db.services) {
      if (svc.status === "done" || svc.status === "paid") continue;
      const state = computeServiceState(svc, today);
      if (state.effectiveStatus !== "grace" && state.effectiveStatus !== "void") continue;
      const scooty = scootyMap.get(svc.scooty_id);
      const customer = scooty ? customerMap.get(scooty.customer_id) : undefined;
      if (!scooty || !customer) continue;
      items.push({
        id: `svc-${svc.id}`,
        name: customer.name,
        subtitle: `${scooty.model} · Service #${svc.number}`,
        badge:
          state.effectiveStatus === "void" ? "Void · ₹100" : `Grace · ${state.graceDaysLeft}d left`,
        variant: state.effectiveStatus === "void" ? "rose" : "amber",
        href: `/customers/${customer.id}`,
        sortDate: svc.due_date,
      });
    }

    for (const rem of db.reminders) {
      if (rem.status !== "pending" || rem.due_date >= today) continue;
      const customer = customerMap.get(rem.customer_id);
      if (!customer) continue;
      items.push({
        id: `rem-${rem.id}`,
        name: customer.name,
        subtitle: `${REMINDER_TYPE_META[rem.type].label} · ${formatShortDate(rem.due_date)}`,
        badge: `${daysBetween(rem.due_date, today)}d late`,
        variant: "rose",
        href: `/messages?highlight=${rem.id}`,
        sortDate: rem.due_date,
      });
    }

    return items.sort((a, b) => a.sortDate.localeCompare(b.sortDate)).slice(0, 6);
  }, [customerMap, db.reminders, db.services, scootyMap, today]);

  const upcoming = useMemo(
    () =>
      db.reminders
        .filter((r) => r.status === "pending" && r.due_date > today && daysBetween(today, r.due_date) <= 7)
        .sort((a, b) => a.due_date.localeCompare(b.due_date))
        .slice(0, 5),
    [db.reminders, today]
  );

  if (loading) {
    return (
      <div className="space-y-6 sm:space-y-8">
        <Skeleton className="h-[84px] w-72 sm:h-[90px]" />
        <Skeleton className="h-[295px] w-full rounded-3xl sm:h-[239px] lg:h-[202px]" />
        <div className="grid h-[336px] grid-cols-2 gap-3.5 sm:h-[316px] sm:gap-4 lg:h-[169px] lg:grid-cols-4 xl:h-[150px]">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const chips: Array<{ label: string; count: number }> = [
    { label: "Service", count: groupCounts.service },
    { label: "EMI", count: groupCounts.emi },
    { label: "Feedback & reviews", count: groupCounts.feedback },
    { label: "Delivery", count: groupCounts.delivery },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow={formatLongDay(today)}
        title={`Hello, ${db.settings.owner_name.split(" ")[0] || "there"}`}
        subtitle="Everything due today, worked out automatically."
      />

      <section className="rise-in relative overflow-hidden rounded-3xl bg-side p-6 text-white shadow-lift sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand/60 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              Message centre
            </div>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="font-display text-6xl font-semibold leading-none tracking-tight tabular-nums">
                {pendingTotal}
              </span>
              <span className="text-[15px] text-[#c3c2da]">
                {pendingTotal === 1 ? "message" : "messages"} ready to send
              </span>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {chips
                .filter((c) => c.count > 0)
                .map((c) => (
                  <span
                    key={c.label}
                    className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/10"
                  >
                    {c.label}
                    <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-side tabular-nums">
                      {c.count}
                    </span>
                  </span>
                ))}
            </div>
          </div>
          <Button asChild variant="accent" size="lg" className="shrink-0 self-start sm:self-auto">
            <Link href="/messages">
              Open messages
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Customers"
          value={stats.customers}
          hint="One scooty each"
          icon={<Users className="h-[18px] w-[18px]" />}
          tone="bg-brand-soft text-brand"
        />
        <StatCard
          label="Deliveries this month"
          value={stats.deliveriesThisMonth}
          hint="New scooties handed over"
          icon={<CalendarDays className="h-[18px] w-[18px]" />}
          tone="bg-emerald-50 text-emerald-700"
        />
        <StatCard
          label="Services to watch"
          value={stats.servicesDue}
          hint="Due within 7 days or lapsing"
          icon={<Wrench className="h-[18px] w-[18px]" />}
          tone="bg-accent-soft text-accent-ink"
        />
        <StatCard
          label="EMIs coming up"
          value={stats.emiSoon}
          hint={emiSoonAmount > 0 ? `${formatRupees(emiSoonAmount)} due in 3 days` : "Within the next 3 days"}
          icon={<Landmark className="h-[18px] w-[18px]" />}
          tone="bg-rose-50 text-rose-700"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5 lg:gap-6">
        <Card className="lg:col-span-3">
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                Today&rsquo;s messages
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">English and Bengali, ready to send</p>
            </div>
            <Link
              href="/messages"
              className="-mr-2 inline-flex min-h-11 items-center gap-1 px-2 text-[13px] font-bold text-brand hover:underline"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {todaysReminders.length === 0 ? (
            <EmptyState
              icon={<MessageSquareText className="h-5 w-5" />}
              title="Nothing scheduled today"
              description="New reminders appear here automatically on their date."
            />
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {todaysReminders.slice(0, 6).map((rem) => {
                const customer = customerMap.get(rem.customer_id);
                const scooty = customer ? scootyByCustomer.get(customer.id) : undefined;
                const meta = REMINDER_TYPE_META[rem.type];
                const { en } = splitBilingualMessage(rem.message_text);
                return (
                  <li key={rem.id}>
                    <Link
                      href={`/messages?highlight=${rem.id}`}
                      className="flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-surface-2 sm:px-6"
                    >
                      <Avatar name={customer?.name || "?"} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          <span className="text-[15px] font-bold text-ink">
                            {customer?.name || "Customer"}
                          </span>
                          <Badge variant={meta.tone}>{meta.shortLabel}</Badge>
                        </div>
                        {scooty && (
                          <div className="mt-0.5 text-xs text-muted">
                            {scooty.model}
                            {scooty.reg_no ? ` · ${scooty.reg_no}` : ""}
                          </div>
                        )}
                        <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-2">
                          {en}
                        </p>
                      </div>
                      <ArrowRight className="mt-1 hidden h-4 w-4 shrink-0 text-faint sm:block" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {todaysReminders.length > 6 && (
            <div className="border-t border-line px-5 py-3.5 text-center sm:px-6">
              <Link href="/messages" className="inline-flex min-h-11 items-center px-3 text-[13px] font-bold text-brand hover:underline">
                +{todaysReminders.length - 6} more today
              </Link>
            </div>
          )}
        </Card>

        <div className="space-y-5 lg:col-span-2 lg:space-y-6">
          <Card>
            <div className="px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
              <h2 className="font-display text-xl font-semibold tracking-tight">Needs attention</h2>
              <p className="mt-0.5 text-[13px] text-muted">Grace periods, voids and late messages</p>
            </div>
            {attention.length === 0 ? (
              <EmptyState
                icon={<AlertTriangle className="h-5 w-5" />}
                title="All clear"
                description="No lapsing services or late messages."
              />
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {attention.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2 sm:px-6"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-ink">{item.name}</div>
                        <div className="mt-0.5 truncate text-xs text-muted">{item.subtitle}</div>
                      </div>
                      <Badge variant={item.variant}>{item.badge}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
              <h2 className="font-display text-xl font-semibold tracking-tight">Loan EMIs</h2>
              <p className="mt-0.5 text-[13px] text-muted">Next dates, amounts and progress</p>
            </div>
            {upcomingEmis.length === 0 ? (
              <EmptyState title="No active loans" />
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {upcomingEmis.map((loan) => {
                  const customer = customerMap.get(loan.customer_id);
                  return (
                    <li key={loan.id}>
                      <Link
                        href={`/customers/${loan.customer_id}`}
                        className="block px-5 py-3.5 transition-colors hover:bg-surface-2 sm:px-6"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-ink">
                              {customer?.name || "Customer"}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-muted">
                              {loan.company} · {formatRupees(loan.emi_amount)}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-bold tabular-nums text-ink-2 ring-1 ring-inset ring-line">
                            {loan.next_emi_date === today ? "Today" : formatShortDate(loan.next_emi_date)}
                          </span>
                        </div>
                        <LoanProgress loan={loan} className="mt-2.5" showPaidCount={false} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <div className="px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
              <h2 className="font-display text-xl font-semibold tracking-tight">Coming up</h2>
              <p className="mt-0.5 text-[13px] text-muted">Scheduled for the next 7 days</p>
            </div>
            {upcoming.length === 0 ? (
              <EmptyState title="Quiet week ahead" />
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {upcoming.map((rem) => {
                  const customer = customerMap.get(rem.customer_id);
                  const meta = REMINDER_TYPE_META[rem.type];
                  return (
                    <li
                      key={rem.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-ink">
                          {customer?.name || "Customer"}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-muted">{meta.label}</div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-bold tabular-nums text-ink-2 ring-1 ring-inset ring-line">
                        {formatShortDate(rem.due_date)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
