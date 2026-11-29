"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Bike, Copy, Printer } from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/page";
import { computeServiceState } from "@/lib/schedule";
import { formatRupees, loanProgressLabel } from "@/lib/loan";
import { formatDisplayDate, isPlaceholderEmail } from "@/lib/utils";

export default function CustomerReceiptPage() {
  const params = useParams<{ id: string }>();
  const { db, loading, today, notify } = useRideCare();

  const customer = useMemo(
    () => db.customers.find((c) => c.id === params.id),
    [db.customers, params.id]
  );
  const scooty = useMemo(
    () => db.scooties.find((s) => s.customer_id === params.id),
    [db.scooties, params.id]
  );
  const services = useMemo(
    () =>
      scooty
        ? db.services.filter((s) => s.scooty_id === scooty.id).sort((a, b) => a.number - b.number)
        : [],
    [db.services, scooty]
  );
  const loan = useMemo(
    () =>
      db.loans
        .filter((l) => l.customer_id === params.id)
        .sort((a, b) =>
          a.status === b.status
            ? b.created_at.localeCompare(a.created_at)
            : a.status === "active"
            ? -1
            : 1
        )[0],
    [db.loans, params.id]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-[520px] w-full" />
      </div>
    );
  }

  if (!customer || !scooty) {
    return (
      <Card>
        <EmptyState
          title="Receipt unavailable"
          description="Customer or scooty record could not be found."
          action={
            <Button asChild variant="outline">
              <Link href="/customers">
                <ArrowLeft className="h-4 w-4" />
                Back to customers
              </Link>
            </Button>
          }
        />
      </Card>
    );
  }

  const serviceLines = services.map((svc) => {
    const state = computeServiceState(svc, today);
    let statusLabel = `Pending (due ${formatDisplayDate(svc.due_date)}, grace till ${formatDisplayDate(state.graceEndDate)})`;
    let feeLabel = "₹0 (Free)";
    if (svc.status === "done") {
      statusLabel = `Completed ${svc.done_date ? formatDisplayDate(svc.done_date) : ""} at ${(svc.km_at_service ?? 0).toLocaleString("en-IN")} km`;
      feeLabel = "₹0 (Free)";
    } else if (svc.status === "paid") {
      statusLabel = `Completed late ${svc.done_date ? formatDisplayDate(svc.done_date) : ""} at ${(svc.km_at_service ?? 0).toLocaleString("en-IN")} km`;
      feeLabel = formatRupees(svc.charge || 100);
    } else if (state.effectiveStatus === "void") {
      statusLabel = `Grace ended ${formatDisplayDate(state.graceEndDate)}`;
      feeLabel = "₹100";
    }
    return { svc, statusLabel, feeLabel };
  });

  const handleCopySummary = async () => {
    const lines = [
      `*${db.settings.business_name || "RideCare Motors"}* — Delivery & Service Card`,
      `Customer: ${customer.name} (${customer.phone})`,
      `Scooty: ${scooty.model}`,
      `Delivered: ${formatDisplayDate(scooty.delivery_date)} · Odometer: ${scooty.last_km.toLocaleString("en-IN")} km`,
      "",
      "Free Services (1, 2, 3 months · 10-day grace):",
      ...serviceLines.map(
        ({ svc, statusLabel, feeLabel }) =>
          `• Service #${svc.number} (${svc.km_target.toLocaleString("en-IN")} km): ${statusLabel} [${feeLabel}]`
      ),
    ];
    if (loan) {
      lines.push(
        "",
        `Loan: ${loan.company} · ${formatRupees(loan.emi_amount)}/month · ${loanProgressLabel(loan)}${
          loan.status === "active" ? ` · Next EMI ${formatDisplayDate(loan.next_emi_date)}` : ""
        }`
      );
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      notify({ title: "Receipt summary copied", variant: "success" });
    } catch {
      notify({ title: "Could not copy to clipboard", variant: "error" });
    }
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="outline">
          <Link href={`/customers/${customer.id}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to {customer.name.split(" ")[0]}
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleCopySummary}>
            <Copy className="h-4 w-4" />
            Copy WhatsApp summary
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
        </div>
      </div>

      <article className="mx-auto max-w-3xl rounded-3xl border border-line bg-white p-6 shadow-soft sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-side text-accent print:border print:border-slate-300 print:bg-white print:text-slate-900">
              <Bike className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
                {db.settings.business_name || "RideCare Motors"}
              </h1>
              <p className="text-xs font-medium text-muted">
                Scooty Delivery & Free Service Card
                {!isPlaceholderEmail(db.settings.sender_email) ? ` · ${db.settings.sender_email}` : ""}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Issued date
            </div>
            <div className="text-sm font-bold text-ink">{formatDisplayDate(today)}</div>
            <div className="mt-0.5 font-mono text-[11px] text-faint">
              Ref #{customer.id.slice(0, 8).toUpperCase()}
            </div>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-6 border-b border-line py-6 sm:grid-cols-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Customer details
            </div>
            <div className="mt-2 text-lg font-bold text-ink">{customer.name}</div>
            <div className="mt-1 text-sm text-ink-2">{customer.phone}</div>
            {customer.email && <div className="text-sm text-muted">{customer.email}</div>}
            {customer.address && <div className="mt-1 text-xs text-muted">{customer.address}</div>}
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
              Vehicle details
            </div>
            <div className="mt-2 text-lg font-bold text-ink">{scooty.model}</div>
            <div className="mt-1 text-sm text-ink-2">
              Delivery date: <b>{formatDisplayDate(scooty.delivery_date)}</b>
            </div>
            <div className="text-sm text-ink-2">
              Current odometer: <b>{scooty.last_km.toLocaleString("en-IN")} km</b>
            </div>
          </div>
        </section>

        <section className="border-b border-line py-6">
          <h2 className="font-display text-lg font-semibold text-ink">Free Service Schedule</h2>
          <p className="mt-0.5 text-xs text-muted">
            Three free services at 1, 2 and 3 months (or km target, whichever comes first). Each
            service includes a 10-day grace window; ₹100 applies after the grace window closes.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] font-bold uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-4">Service</th>
                  <th className="py-2.5 pr-4">Target km</th>
                  <th className="py-2.5 pr-4">Status / Dates</th>
                  <th className="py-2.5 text-right">Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {serviceLines.map(({ svc, statusLabel, feeLabel }) => (
                  <tr key={svc.id}>
                    <td className="py-3 pr-4 font-bold text-ink">#{svc.number}</td>
                    <td className="py-3 pr-4 tabular-nums text-ink-2">
                      {svc.km_target.toLocaleString("en-IN")} km
                    </td>
                    <td className="py-3 pr-4 text-ink-2">{statusLabel}</td>
                    <td className="py-3 text-right font-bold tabular-nums text-ink">{feeLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {loan && (
          <section className="border-b border-line py-6">
            <h2 className="font-display text-lg font-semibold text-ink">Loan EMI Summary</h2>
            <dl className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs font-semibold text-muted">Finance company</dt>
                <dd className="mt-0.5 font-bold text-ink">{loan.company}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted">Monthly EMI</dt>
                <dd className="mt-0.5 font-bold tabular-nums text-ink">
                  {formatRupees(loan.emi_amount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted">Progress</dt>
                <dd className="mt-0.5 font-bold tabular-nums text-ink">
                  {loanProgressLabel(loan)} ({loan.status === "closed" ? "Closed" : "Active"})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted">
                  {loan.status === "closed" ? "Last EMI date" : "Next EMI date"}
                </dt>
                <dd className="mt-0.5 font-bold text-ink">{formatDisplayDate(loan.next_emi_date)}</dd>
              </div>
            </dl>
          </section>
        )}

        <footer className="mt-8 flex flex-col justify-between gap-6 pt-4 text-xs text-muted sm:flex-row sm:items-end">
          <div>
            <p className="font-semibold text-ink-2">Thank you for riding with {db.settings.business_name || "RideCare Motors"}!</p>
            <p className="mt-0.5">Please keep this card handy during your 3 free service visits.</p>
          </div>
          <div className="w-48 border-t border-line-strong pt-2 text-center font-semibold text-ink-2">
            Authorised Signatory
          </div>
        </footer>
      </article>
    </div>
  );
}
