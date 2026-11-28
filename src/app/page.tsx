"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  CalendarClock,
  CheckCircle2,
  Landmark,
  MessageSquareText,
  Plus,
  RefreshCw,
  Users,
  Wrench,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { computeServiceState } from "@/lib/schedule";
import { REMINDER_TYPE_META, splitBilingualMessage } from "@/lib/templates";
import { daysBetween, formatDisplayDate, formatShortDate } from "@/lib/utils";

export default function DashboardPage() {
  const { db, loading, syncing, today, openAddDeliveryForCustomer, runDailyCron } =
    useRideCare();

  const stats = useMemo(() => {
    const monthPrefix = today.slice(0, 7); // YYYY-MM
    const deliveriesThisMonth = db.scooties.filter((s) =>
      s.delivery_date.startsWith(monthPrefix)
    ).length;

    const servicesDueCount = db.services.filter((s) => {
      if (s.status === "done" || s.status === "paid") return false;
      const diff = daysBetween(today, s.due_date);
      return diff <= 7; // due within 7 days, today, grace, or void
    }).length;

    const loansEmiSoonCount = db.loans.filter((l) => {
      if (l.status !== "active") return false;
      const diff = daysBetween(today, l.next_emi_date);
      return diff <= 3;
    }).length;

    const pendingMessagesCount = db.reminders.filter(
      (r) => r.status === "pending" && r.due_date <= today
    ).length;

    return {
      customers: db.customers.length,
      scooties: db.scooties.length,
      deliveriesThisMonth,
      servicesDue: servicesDueCount,
      loansEmiSoon: loansEmiSoonCount,
      pendingMessages: pendingMessagesCount,
    };
  }, [db, today]);

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );

  const scootyByCustomer = useMemo(() => {
    const map = new Map<string, (typeof db.scooties)[number]>();
    for (const sc of db.scooties) {
      if (!map.has(sc.customer_id)) map.set(sc.customer_id, sc);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.scooties]);

  const scootyMap = useMemo(
    () => new Map(db.scooties.map((s) => [s.id, s])),
    [db.scooties]
  );

  const todaysReminders = useMemo(
    () =>
      db.reminders
        .filter((r) => r.status === "pending" && r.due_date === today)
        .sort((a, b) => a.type.localeCompare(b.type)),
    [db.reminders, today]
  );

  const overdueItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "service" | "reminder" | "emi";
      customerId: string;
      customerName: string;
      subtitle: string;
      badgeText: string;
      badgeVariant: "amber" | "rose";
      href: string;
      sortDate: string;
    }> = [];

    // Overdue services (in grace or void)
    for (const svc of db.services) {
      if (svc.status === "done" || svc.status === "paid") continue;
      const state = computeServiceState(svc, today);
      if (state.effectiveStatus === "grace" || state.effectiveStatus === "void") {
        const scooty = scootyMap.get(svc.scooty_id);
        const customer = scooty ? customerMap.get(scooty.customer_id) : undefined;
        if (!scooty || !customer) continue;
        items.push({
          id: `svc-${svc.id}`,
          kind: "service",
          customerId: customer.id,
          customerName: customer.name,
          subtitle: `${scooty.model} (${scooty.reg_no || "No Reg"}) · Service #${svc.number} (${svc.km_target} km)`,
          badgeText:
            state.effectiveStatus === "void"
              ? "Void · ₹100"
              : `Grace · ${state.graceDaysLeft}d left`,
          badgeVariant: state.effectiveStatus === "void" ? "rose" : "amber",
          href: `/customers/${customer.id}`,
          sortDate: svc.due_date,
        });
      }
    }

    // Overdue pending reminders (due_date < today)
    for (const rem of db.reminders) {
      if (rem.status !== "pending" || rem.due_date >= today) continue;
      const customer = customerMap.get(rem.customer_id);
      if (!customer) continue;
      const meta = REMINDER_TYPE_META[rem.type];
      const daysLate = daysBetween(rem.due_date, today);
      items.push({
        id: `rem-${rem.id}`,
        kind: "reminder",
        customerId: customer.id,
        customerName: customer.name,
        subtitle: `${meta?.label || rem.type} · Scheduled ${formatShortDate(rem.due_date)}`,
        badgeText: `${daysLate}d overdue`,
        badgeVariant: "rose",
        href: `/messages?highlight=${rem.id}`,
        sortDate: rem.due_date,
      });
    }

    // Overdue active EMIs
    for (const loan of db.loans) {
      if (loan.status !== "active" || loan.next_emi_date >= today) continue;
      const customer = customerMap.get(loan.customer_id);
      if (!customer) continue;
      const daysLate = daysBetween(loan.next_emi_date, today);
      items.push({
        id: `loan-${loan.id}`,
        kind: "emi",
        customerId: customer.id,
        customerName: customer.name,
        subtitle: `${loan.company} EMI (${loan.loan_ref_id || "Active Loan"})`,
        badgeText: `EMI ${daysLate}d overdue`,
        badgeVariant: "rose",
        href: `/customers/${customer.id}`,
        sortDate: loan.next_emi_date,
      });
    }

    return items.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
  }, [customerMap, db.loans, db.reminders, db.services, scootyMap, today]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  const statCards = [
    {
      label: "Customers",
      value: stats.customers,
      icon: Users,
      tone: "text-teal-700 bg-teal-50",
      href: "/customers",
    },
    {
      label: "Scooties",
      value: stats.scooties,
      icon: Bike,
      tone: "text-slate-700 bg-slate-100",
      href: "/customers",
    },
    {
      label: "Deliveries (Month)",
      value: stats.deliveriesThisMonth,
      icon: CalendarClock,
      tone: "text-indigo-700 bg-indigo-50",
      href: "/customers",
    },
    {
      label: "Services Due",
      value: stats.servicesDue,
      icon: Wrench,
      tone: "text-amber-700 bg-amber-50",
      href: "/customers?filter=due",
    },
    {
      label: "EMI Soon (≤3d)",
      value: stats.loansEmiSoon,
      icon: Landmark,
      tone: "text-amber-700 bg-amber-50",
      href: "/customers?filter=loan",
    },
    {
      label: "Pending Messages",
      value: stats.pendingMessages,
      icon: MessageSquareText,
      tone: "text-rose-700 bg-rose-50",
      href: "/messages",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {formatDisplayDate(today)} · {db.settings.business_name} overview
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => runDailyCron()}
            disabled={syncing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Run Daily Check
          </Button>
          <Button size="sm" onClick={() => openAddDeliveryForCustomer()}>
            <Plus className="h-4 w-4" />
            Add Delivery
          </Button>
        </div>
      </div>

      {/* 1.1 Overview KPI Grid */}
      <section aria-label="Overview metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group">
              <Card className="h-full transition-all group-hover:border-teal-300 group-hover:shadow-sm">
                <CardContent className="p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 leading-tight">
                      {card.label}
                    </span>
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.tone}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {card.value}
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* 1.2 Today's Reminders & Overdue Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Today's Reminders */}
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <CardTitle className="flex items-center gap-2">
                Today&apos;s Reminders
                <Badge variant="teal" className="tabular-nums">
                  {todaysReminders.length}
                </Badge>
              </CardTitle>
              <CardDescription>Tap any reminder to open &amp; send in EN + BN</CardDescription>
            </div>
            <Link
              href="/messages"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 shrink-0"
            >
              All messages
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>

          <CardContent className="p-3 sm:p-4 flex-1">
            {todaysReminders.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-slate-500">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
                <p className="text-sm font-medium text-slate-800">All caught up for today!</p>
                <p className="text-xs text-slate-500 mt-1">
                  No pending reminders scheduled for {formatShortDate(today)}.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {todaysReminders.map((rem) => {
                  const customer = customerMap.get(rem.customer_id);
                  const scooty = customer ? scootyByCustomer.get(customer.id) : undefined;
                  const meta = REMINDER_TYPE_META[rem.type];
                  const { en } = splitBilingualMessage(rem.message_text);

                  return (
                    <Link
                      key={rem.id}
                      href={`/messages?highlight=${rem.id}`}
                      className="block py-3 first:pt-1 last:pb-1 hover:bg-slate-50/90 -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {customer?.name || "Customer"}
                            </span>
                            <Badge variant={meta?.tone || "default"}>
                              {meta?.shortLabel || rem.type}
                            </Badge>
                          </div>
                          {scooty && (
                            <div className="text-xs text-slate-500 mt-0.5 truncate">
                              {scooty.model} · {scooty.reg_no || "Reg pending"}
                            </div>
                          )}
                        </div>
                        <ArrowRight className="h-4 w-4 text-slate-400 shrink-0 mt-1" />
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                        {en}
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Overdue List */}
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <CardTitle className="flex items-center gap-2">
                Overdue &amp; Grace Watch
                <Badge variant={overdueItems.length > 0 ? "rose" : "emerald"} className="tabular-nums">
                  {overdueItems.length}
                </Badge>
              </CardTitle>
              <CardDescription>
                Services in 10-day grace / ₹100 void &amp; unsent past reminders
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="p-3 sm:p-4 flex-1">
            {overdueItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-10 px-4 text-slate-500">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mb-2" />
                <p className="text-sm font-medium text-slate-800">Zero overdue items</p>
                <p className="text-xs text-slate-500 mt-1">
                  All services, EMIs, and reminders are on track.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {overdueItems.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1 hover:bg-slate-50/90 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          item.badgeVariant === "rose" ? "text-rose-600" : "text-amber-600"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {item.customerName}
                          </span>
                          <Badge variant={item.badgeVariant}>{item.badgeText}</Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">{item.subtitle}</p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
