"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, ChevronRight, Landmark, Plus, Search, Users } from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, EmptyState, PageHeader } from "@/components/ui/page";
import { describeService, focusService } from "@/lib/service-ui";
import { formatRupees, loanProgressLabel } from "@/lib/loan";
import { cn, formatDisplayDate, formatShortDate } from "@/lib/utils";
import type { Loan, Scooty, ServiceRecord } from "@/types/ridecare";

type FilterType = "all" | "due" | "void" | "loan";
type SortType = "delivery_desc" | "service_due" | "next_emi" | "name_asc";

const FILTERS: Array<{ key: FilterType; label: string }> = [
  { key: "all", label: "All" },
  { key: "due", label: "Service due" },
  { key: "void", label: "Void · ₹100" },
  { key: "loan", label: "On loan" },
];

const CUSTOMERS_PER_PAGE = 40;

export default function CustomersPage() {
  const { db, loading, today, openAddDelivery } = useRideCare();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [sortBy, setSortBy] = useState<SortType>("delivery_desc");
  const [pageState, setPageState] = useState({ key: "", count: CUSTOMERS_PER_PAGE });

  const rows = useMemo(() => {
    const scootyByCustomer = new Map<string, Scooty>();
    for (const s of db.scooties) {
      if (!scootyByCustomer.has(s.customer_id)) scootyByCustomer.set(s.customer_id, s);
    }

    const servicesByScooty = new Map<string, ServiceRecord[]>();
    for (const sv of db.services) {
      const list = servicesByScooty.get(sv.scooty_id);
      if (list) list.push(sv);
      else servicesByScooty.set(sv.scooty_id, [sv]);
    }

    const loansByCustomer = new Map<string, Loan[]>();
    for (const l of db.loans) {
      const list = loansByCustomer.get(l.customer_id);
      if (list) list.push(l);
      else loansByCustomer.set(l.customer_id, [l]);
    }

    return db.customers.map((customer) => {
      const scooty = scootyByCustomer.get(customer.id);
      const services = scooty ? servicesByScooty.get(scooty.id) ?? [] : [];
      const focus = focusService(services);
      const descriptor = focus ? describeService(focus, today) : undefined;
      const customerLoans = loansByCustomer.get(customer.id) ?? [];
      const loan = customerLoans
        .filter((l) => l.status === "active")
        .sort((a, b) => a.next_emi_date.localeCompare(b.next_emi_date))[0];

      const statuses = services.map((sv) => describeService(sv, today).state);
      const hasVoid = statuses.some((s) => s.effectiveStatus === "void");
      const needsAttention = statuses.some(
        (s) =>
          s.effectiveStatus === "due_today" ||
          s.effectiveStatus === "grace" ||
          s.effectiveStatus === "void" ||
          (s.effectiveStatus === "upcoming" && s.daysUntilDue <= 7)
      );
      const loanSearchText = customerLoans
        .flatMap((l) => [
          l.company,
          l.next_emi_date,
          formatDisplayDate(l.next_emi_date),
          formatShortDate(l.next_emi_date),
          String(l.emi_amount),
        ])
        .join(" ");
      return { customer, scooty, focus, descriptor, loan, hasVoid, needsAttention, loanSearchText };
    });
  }, [db.customers, db.loans, db.scooties, db.services, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (filter === "due" && !row.needsAttention) return false;
      if (filter === "void" && !row.hasVoid) return false;
      if (filter === "loan" && !row.loan) return false;
      if (!q) return true;
      const hay = [
        row.customer.name,
        row.customer.phone,
        row.customer.email || "",
        row.scooty?.model || "",
        row.loanSearchText,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name_asc") return a.customer.name.localeCompare(b.customer.name);
      if (sortBy === "service_due") {
        const ad = a.focus?.due_date ?? "9999-12-31";
        const bd = b.focus?.due_date ?? "9999-12-31";
        return ad.localeCompare(bd);
      }
      if (sortBy === "next_emi") {
        const ad = a.loan?.next_emi_date ?? "9999-12-31";
        const bd = b.loan?.next_emi_date ?? "9999-12-31";
        return ad.localeCompare(bd);
      }
      const ad = a.scooty?.delivery_date ?? "";
      const bd = b.scooty?.delivery_date ?? "";
      return bd.localeCompare(ad);
    });
  }, [rows, filter, query, sortBy]);

  const listKey = `${filter}|${sortBy}|${query.trim().toLowerCase()}`;
  const visibleCount = pageState.key === listKey ? pageState.count : CUSTOMERS_PER_PAGE;

  if (loading) {
    return (
      <div className="space-y-6 sm:space-y-7">
        <PageHeader title="Customers" subtitle="Loading customers…" />
        <Skeleton className="h-12 w-full" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-7">
      <PageHeader
        title="Customers"
        subtitle={`${db.customers.length} customers, one scooty each`}
        actions={
          <Button onClick={() => openAddDelivery()} className="hidden sm:inline-flex">
            <Plus className="h-4 w-4" strokeWidth={2.6} />
            Add Delivery
          </Button>
        }
      />

      <div className="space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-faint" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, phone, scooty, company or EMI date"
              className="h-12 rounded-2xl pl-11 shadow-soft"
              aria-label="Search customers"
            />
          </div>
          <label className="flex h-12 shrink-0 items-center gap-2 rounded-2xl border border-line-strong bg-surface px-3.5 text-[13px] font-semibold text-ink-2 shadow-soft">
            <ArrowUpDown className="h-4 w-4 text-muted" />
            <span className="sr-only">Sort customers</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortType)}
              aria-label="Sort customers"
              className="cursor-pointer bg-transparent pr-1 font-semibold text-ink outline-none"
            >
              <option value="delivery_desc">Newest delivery</option>
              <option value="service_due">Service due</option>
              <option value="next_emi">Next EMI</option>
              <option value="name_asc">Name A–Z</option>
            </select>
          </label>
        </div>
        <div className="scroll-hide -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "h-9 shrink-0 cursor-pointer rounded-full px-4 pointer-coarse:h-11 text-[13px] font-bold transition-all",
                filter === f.key
                  ? "bg-side text-white shadow-soft"
                  : "bg-surface text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-surface-2"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={db.customers.length === 0 ? "No customers yet" : "No matches"}
            description={
              db.customers.length === 0
                ? "Add your first delivery to create a customer."
                : "Try a different search or filter."
            }
            action={
              db.customers.length === 0 ? (
                <Button onClick={() => openAddDelivery()}>
                  <Plus className="h-4 w-4" strokeWidth={2.6} />
                  Add Delivery
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_24px] gap-5 border-b border-line bg-surface-2 px-6 py-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted lg:grid">
            <div>Customer</div>
            <div>Scooty</div>
            <div>Next free service</div>
            <div>Loan EMI</div>
            <div />
          </div>
          <ul className="divide-y divide-line">
            {filtered.slice(0, visibleCount).map(({ customer, scooty, focus, descriptor, loan, hasVoid }) => (
              <li key={customer.id}>
                <Link
                  href={`/customers/${customer.id}`}
                  prefetch={false}
                  className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-2 px-4 py-4 transition-colors hover:bg-surface-2 sm:px-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_24px] lg:gap-5"
                >
                  <div className="col-span-2 flex min-w-0 items-center gap-3.5 lg:col-span-1">
                    <Avatar name={customer.name} />
                    <div className="min-w-0">
                      <div className="truncate text-[15px] font-bold text-ink">{customer.name}</div>
                      <div className="truncate text-xs text-muted">{customer.phone}</div>
                    </div>
                  </div>

                  <ChevronRight className="col-start-3 row-start-1 h-4 w-4 text-faint transition-transform group-hover:translate-x-0.5 lg:col-start-5" />

                  <div className="col-span-3 col-start-1 row-start-2 min-w-0 pl-[54px] lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:pl-0">
                    {scooty ? (
                      <>
                        <div className="truncate text-sm font-semibold text-ink">{scooty.model}</div>
                        <div className="truncate text-xs text-muted">
                          Delivered {formatShortDate(scooty.delivery_date)}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-faint">No scooty</span>
                    )}
                  </div>

                  <div className="col-span-3 col-start-1 row-start-3 flex flex-wrap items-center gap-2 pl-[54px] lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:pl-0">
                    {descriptor && focus ? (
                      <>
                        <Badge variant={descriptor.variant}>
                          #{focus.number} {descriptor.label}
                        </Badge>
                        {descriptor.state.effectiveStatus !== "void" && (
                          <span className="text-xs text-muted">
                            {formatShortDate(focus.due_date)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-faint">None</span>
                    )}
                    {hasVoid && descriptor?.state.effectiveStatus !== "void" && (
                      <Badge variant="rose">Void · ₹100</Badge>
                    )}
                    {loan && (
                      <Badge variant="outline" className="lg:hidden">
                        <Landmark className="h-3 w-3" />
                        {loanProgressLabel(loan)} · {formatRupees(loan.emi_amount)}
                      </Badge>
                    )}
                  </div>

                  <div className="hidden min-w-0 lg:block">
                    {loan ? (
                      <>
                        <div className="truncate text-sm font-semibold text-ink">
                          {loan.company} · {formatRupees(loan.emi_amount)}
                        </div>
                        <div className="text-xs tabular-nums text-muted">
                          {loanProgressLabel(loan)} · next {formatShortDate(loan.next_emi_date)}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-faint">No loan</span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {filtered.length > visibleCount && (
            <button
              type="button"
              onClick={() =>
                setPageState({ key: listKey, count: visibleCount + CUSTOMERS_PER_PAGE })
              }
              className="h-12 w-full cursor-pointer border-t border-line text-[13px] font-bold text-brand hover:bg-surface-2"
            >
              Show {Math.min(CUSTOMERS_PER_PAGE, filtered.length - visibleCount)} more
              <span className="ml-1.5 font-semibold text-muted">
                ({filtered.length - visibleCount} left)
              </span>
            </button>
          )}
        </Card>
      )}
    </div>
  );
}
