"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bike,
  CalendarDays,
  CheckCircle2,
  Download,
  IndianRupee,
  Landmark,
  MessageSquareText,
  Wrench,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/ui/page";
import { computeServiceState } from "@/lib/schedule";
import { formatRupees, loanProgressLabel } from "@/lib/loan";
import { channelLog, latestChannel } from "@/lib/reminder-channels";
import { dateInIndia, formatDisplayDate, parseISODate } from "@/lib/utils";
import { buildCustomersCsv, triggerDownload } from "@/lib/export";

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const d = parseISODate(`${y}-${String(m).padStart(2, "0")}-01`);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(d);
}

export default function ReportsPage() {
  const { db, loading, today, notify } = useRideCare();
  const currentMonth = today.slice(0, 7);

  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    for (const s of db.scooties) {
      if (s.delivery_date) set.add(s.delivery_date.slice(0, 7));
    }
    for (const sv of db.services) {
      if (sv.done_date) set.add(sv.done_date.slice(0, 7));
      if (sv.due_date) set.add(sv.due_date.slice(0, 7));
    }
    for (const r of db.reminders) {
      if (r.due_date) set.add(r.due_date.slice(0, 7));
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [currentMonth, db.reminders, db.scooties, db.services]);

  const [selectedPeriod, setSelectedPeriod] = useState<string>(currentMonth);
  const isAllTime = selectedPeriod === "all";

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );

  const report = useMemo(() => {
    const matchesMonth = (dateStr: string | null | undefined) =>
      isAllTime || Boolean(dateStr && dateStr.startsWith(selectedPeriod));

    const deliveries = db.scooties
      .filter((s) => matchesMonth(s.delivery_date))
      .sort((a, b) => b.delivery_date.localeCompare(a.delivery_date));

    const modelCounts = new Map<string, number>();
    for (const sc of deliveries) {
      const m = sc.model.trim() || "Unknown";
      modelCounts.set(m, (modelCounts.get(m) ?? 0) + 1);
    }
    const topModels = [...modelCounts.entries()].sort((a, b) => b[1] - a[1]);

    // Services activity in period
    let freeDone = 0;
    let paidDone = 0;
    let paidRevenue = 0;
    let currentlyVoid = 0;
    let duePending = 0;

    for (const svc of db.services) {
      if (svc.status === "done" && matchesMonth(svc.done_date)) {
        freeDone += 1;
      } else if (svc.status === "paid" && matchesMonth(svc.done_date)) {
        paidDone += 1;
        paidRevenue += svc.charge || 100;
      } else if (svc.status === "pending" || svc.status === "void") {
        const state = computeServiceState(svc, today);
        if (matchesMonth(svc.due_date)) {
          if (state.effectiveStatus === "void") currentlyVoid += 1;
          else duePending += 1;
        }
      }
    }

    // Messages in period
    let msgSent = 0;
    let msgPending = 0;
    let msgSkipped = 0;
    let autoEmailed = 0;
    const channelCounts = { whatsapp: 0, sms: 0, email: 0, manual: 0 };

    for (const rem of db.reminders) {
      const refDate = rem.sent_at ? dateInIndia(rem.sent_at) : rem.due_date;
      if (!matchesMonth(rem.status === "sent" ? refDate : rem.due_date)) continue;
      if (rem.status === "sent") {
        msgSent += 1;
        const ch = rem.channel ?? latestChannel(rem);
        if (ch === "whatsapp") channelCounts.whatsapp += 1;
        else if (ch === "sms") channelCounts.sms += 1;
        else if (ch === "email") channelCounts.email += 1;
        else channelCounts.manual += 1;
      } else if (rem.status === "skipped") {
        msgSkipped += 1;
      } else {
        if (channelLog(rem).email) autoEmailed += 1;
        if (rem.due_date <= today) msgPending += 1;
      }
    }

    // Loans
    const activeLoans = db.loans.filter((l) => l.status === "active");
    const newLoans = db.loans.filter((l) => matchesMonth(dateInIndia(l.created_at)));
    const byCompany = new Map<string, { activeCount: number; monthlyBook: number }>();
    for (const l of activeLoans) {
      const entry = byCompany.get(l.company) ?? { activeCount: 0, monthlyBook: 0 };
      entry.activeCount += 1;
      entry.monthlyBook += l.emi_amount;
      byCompany.set(l.company, entry);
    }
    const activeEmiBook = activeLoans.reduce((sum, l) => sum + l.emi_amount, 0);

    return {
      deliveries,
      topModels,
      freeDone,
      paidDone,
      paidRevenue,
      currentlyVoid,
      duePending,
      msgSent,
      msgPending,
      msgSkipped,
      autoEmailed,
      channelCounts,
      activeLoansCount: activeLoans.length,
      newLoansCount: newLoans.length,
      activeEmiBook,
      byCompany: [...byCompany.entries()].sort((a, b) => b[1].monthlyBook - a[1].monthlyBook),
    };
  }, [db.loans, db.reminders, db.scooties, db.services, isAllTime, selectedPeriod, today]);

  if (loading) {
    return (
      <div className="space-y-6 sm:space-y-8">
        <PageHeader
          title="Reports"
          subtitle="Deliveries, services, fees and EMI portfolio."
        />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const periodLabel = isAllTime ? "All time" : formatMonthLabel(selectedPeriod);

  const handleExportPeriod = () => {
    const periodCustomerIds = new Set(report.deliveries.map((sc) => sc.customer_id));
    const periodScootyIds = new Set(report.deliveries.map((sc) => sc.id));
    const filteredDb = isAllTime
      ? db
      : {
          ...db,
          scooties: report.deliveries,
          customers: db.customers.filter((c) => periodCustomerIds.has(c.id)),
          services: db.services.filter((s) => periodScootyIds.has(s.scooty_id)),
          loans: db.loans.filter((l) => periodCustomerIds.has(l.customer_id)),
        };
    triggerDownload(
      `ridecare-deliveries-${selectedPeriod}.csv`,
      buildCustomersCsv(filteredDb),
      "text/csv;charset=utf-8"
    );
    notify({
      title: `${periodLabel} ${isAllTime ? "customer" : "deliveries"} CSV downloaded`,
      variant: "success",
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title="Reports"
        subtitle={`Deliveries, services, fees and EMI portfolio for ${periodLabel}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <label className="flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-sm font-semibold text-ink shadow-soft">
              <CalendarDays className="h-4 w-4 text-brand" />
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                aria-label="Report period"
                className="cursor-pointer bg-transparent font-semibold text-ink outline-none"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
                <option value="all">All time</option>
              </select>
            </label>
            <Button variant="outline" onClick={handleExportPeriod}>
              <Download className="h-4 w-4" />
              {isAllTime ? "Export CSV" : "Export deliveries CSV"}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-semibold text-muted">Deliveries</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Bike className="h-[18px] w-[18px]" />
            </span>
          </div>
          <div className="mt-3 font-display text-4xl font-semibold tabular-nums text-ink">
            {report.deliveries.length}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            {report.topModels[0]
              ? `Top: ${report.topModels[0][0]} (${report.topModels[0][1]})`
              : "No deliveries in period"}
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-semibold text-muted">Services settled</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Wrench className="h-[18px] w-[18px]" />
            </span>
          </div>
          <div className="mt-3 font-display text-4xl font-semibold tabular-nums text-ink">
            {report.freeDone + report.paidDone}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            {report.freeDone} free · {report.paidDone} paid ({formatRupees(report.paidRevenue)})
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-semibold text-muted">Messages sent</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <MessageSquareText className="h-[18px] w-[18px]" />
            </span>
          </div>
          <div className="mt-3 font-display text-4xl font-semibold tabular-nums text-ink">
            {report.msgSent}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            {report.msgPending} due pending · {report.msgSkipped} skipped
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-semibold text-muted">Active EMI book</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
              <IndianRupee className="h-[18px] w-[18px]" />
            </span>
          </div>
          <div className="mt-3 font-display text-3xl font-semibold tabular-nums text-ink sm:text-4xl">
            {formatRupees(report.activeEmiBook)}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            {report.activeLoansCount} active loans · {report.newLoansCount} added
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
            Service & late-fee breakdown
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Free visits vs ₹100 post-grace visits in {periodLabel}
          </p>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
              <dt className="flex items-center gap-2 font-semibold text-ink">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Free services completed (₹0)
              </dt>
              <dd className="font-bold tabular-nums text-ink">{report.freeDone}</dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
              <dt className="font-semibold text-ink">Paid services completed (₹100)</dt>
              <dd className="font-bold tabular-nums text-ink">
                {report.paidDone} ({formatRupees(report.paidRevenue)})
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
              <dt className="font-semibold text-ink">Void services due in period (unsettled)</dt>
              <dd className="font-bold tabular-nums text-rose-700">{report.currentlyVoid}</dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3">
              <dt className="font-semibold text-ink">Pending services due in period</dt>
              <dd className="font-bold tabular-nums text-ink">{report.duePending}</dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
            Finance & message channels
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Current active loans by finance partner and message delivery channels
          </p>
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Active loans by company
              </div>
              {report.byCompany.length === 0 ? (
                <p className="text-sm text-faint">No active loans.</p>
              ) : (
                <div className="space-y-2">
                  {report.byCompany.map(([company, stats]) => (
                    <div
                      key={company}
                      className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-2 font-semibold text-ink">
                        <Landmark className="h-4 w-4 text-brand" />
                        {company}
                      </span>
                      <span className="tabular-nums text-ink-2">
                        <b>{stats.activeCount}</b> loans · <b>{formatRupees(stats.monthlyBook)}</b>/mo
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-line pt-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Sent message channels ({periodLabel})
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-emerald-50 px-3 py-2.5 text-emerald-800">
                  <div className="font-bold">WhatsApp</div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums">
                    {report.channelCounts.whatsapp}
                  </div>
                </div>
                <div className="rounded-xl bg-sky-50 px-3 py-2.5 text-sky-800">
                  <div className="font-bold">SMS</div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums">
                    {report.channelCounts.sms}
                  </div>
                </div>
                <div className="rounded-xl bg-brand-soft px-3 py-2.5 text-brand">
                  <div className="font-bold">Email</div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums">
                    {report.channelCounts.email}
                  </div>
                </div>
                <div className="rounded-xl bg-surface-2 px-3 py-2.5 text-ink-2">
                  <div className="font-bold">Marked</div>
                  <div className="mt-0.5 text-lg font-bold tabular-nums">
                    {report.channelCounts.manual}
                  </div>
                </div>
              </div>
              {report.autoEmailed > 0 && (
                <p className="text-xs text-muted">
                  Plus <span className="font-semibold text-ink-2">{report.autoEmailed}</span> auto-emailed reminder{report.autoEmailed === 1 ? "" : "s"} awaiting Mark sent.
                </p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
            Deliveries in {periodLabel}
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {report.deliveries.length} scooties handed over
          </p>
        </div>
        {report.deliveries.length === 0 ? (
          <EmptyState
            icon={<Bike className="h-5 w-5" />}
            title="No deliveries in this period"
            description="Pick another month or switch to All time."
          />
        ) : (
          <ul className="divide-y divide-line">
            {report.deliveries.map((sc) => {
              const customer = customerMap.get(sc.customer_id);
              const loan = db.loans.find((l) => l.scooty_id === sc.id);
              return (
                <li key={sc.id}>
                  <Link
                    href={`/customers/${sc.customer_id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-2 sm:px-6"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-ink">{customer?.name || "Customer"}</div>
                      <div className="text-xs text-muted">
                        {sc.model} · Delivered {formatDisplayDate(sc.delivery_date)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {loan ? (
                        <Badge variant="outline">
                          {loan.company} · {loanProgressLabel(loan)}
                        </Badge>
                      ) : (
                        <Badge variant="slate">Cash</Badge>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
