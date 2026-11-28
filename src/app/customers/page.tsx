"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Landmark,
  Phone,
  Plus,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { computeServiceState } from "@/lib/schedule";
import { formatShortDate } from "@/lib/utils";

type FilterType = "all" | "due" | "void" | "loan";

export default function CustomersPage() {
  const { db, loading, today, addCustomer, openAddDeliveryForCustomer, notify } =
    useRideCare();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [addCustomerOpen, setAddCustomerOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const enriched = useMemo(() => {
    return db.customers.map((customer) => {
      const scooties = db.scooties.filter((s) => s.customer_id === customer.id);
      const scootyIds = new Set(scooties.map((s) => s.id));
      const services = db.services.filter((sv) => scootyIds.has(sv.scooty_id));
      const loans = db.loans.filter((l) => l.customer_id === customer.id && l.status === "active");

      const serviceStates = services.map((sv) => ({
        sv,
        state: computeServiceState(sv, today),
      }));

      const hasVoid = serviceStates.some((x) => x.state.effectiveStatus === "void");
      const hasGrace = serviceStates.some((x) => x.state.effectiveStatus === "grace");
      const hasDueSoon = serviceStates.some(
        (x) =>
          x.state.effectiveStatus === "due_today" ||
          (x.state.effectiveStatus === "upcoming" && x.state.daysUntilDue <= 7)
      );

      const nextPending = serviceStates
        .filter((x) => x.state.effectiveStatus !== "done" && x.state.effectiveStatus !== "paid")
        .sort((a, b) => a.sv.due_date.localeCompare(b.sv.due_date))[0];

      const nextLoan = loans.sort((a, b) => a.next_emi_date.localeCompare(b.next_emi_date))[0];

      return {
        customer,
        scooties,
        hasVoid,
        hasGrace,
        hasDueSoon,
        nextPending,
        nextLoan,
        hasActiveLoan: loans.length > 0,
      };
    });
  }, [db.customers, db.loans, db.scooties, db.services, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter((row) => {
      if (filter === "due" && !row.hasDueSoon && !row.hasGrace && !row.hasVoid) return false;
      if (filter === "void" && !row.hasVoid) return false;
      if (filter === "loan" && !row.hasActiveLoan) return false;

      if (!q) return true;
      const inCustomer =
        row.customer.name.toLowerCase().includes(q) ||
        row.customer.phone.toLowerCase().includes(q) ||
        (row.customer.email || "").toLowerCase().includes(q);
      const inScooty = row.scooties.some(
        (s) =>
          s.model.toLowerCase().includes(q) ||
          s.reg_no.toLowerCase().includes(q) ||
          s.chassis_no.toLowerCase().includes(q)
      );
      return inCustomer || inScooty;
    });
  }, [enriched, filter, query]);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      notify({ title: "Name and phone are required", variant: "error" });
      return;
    }
    setSaving(true);
    try {
      await addCustomer({
        name: newName,
        phone: newPhone,
        email: newEmail,
        address: newAddress,
        notes: newNotes,
      });
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setNewAddress("");
      setNewNotes("");
      setAddCustomerOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Customers
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {db.customers.length} customers · {db.scooties.length} scooties tracked
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setAddCustomerOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Add Customer
          </Button>
          <Button size="sm" onClick={() => openAddDeliveryForCustomer()}>
            <Plus className="h-4 w-4" />
            Add Delivery
          </Button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, reg no (WB...), chassis no, or model..."
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { key: "all", label: "All" },
              { key: "due", label: "Service Due" },
              { key: "void", label: "Void (₹100)" },
              { key: "loan", label: "Active Loan" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition cursor-pointer ${
                filter === tab.key
                  ? "bg-teal-700 border-teal-700 text-white"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="h-8 w-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">No matching customers</p>
            <p className="text-xs text-slate-500 mt-1">
              Try a different name, phone, registration, or chassis number.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile & Tablet Cards (< lg) */}
          <div className="grid grid-cols-1 gap-3 lg:hidden">
            {filtered.map(({ customer, scooties, nextPending, nextLoan }) => (
              <Link key={customer.id} href={`/customers/${customer.id}`} className="block">
                <Card className="hover:border-teal-300 transition-colors">
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {customer.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                          <Phone className="h-3 w-3 shrink-0" />
                          <span>{customer.phone}</span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    </div>

                    {scooties.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {scooties.map((sc) => (
                          <span
                            key={sc.id}
                            className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {sc.model} · {sc.reg_no || "Reg pending"}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {nextPending ? (
                        <Badge
                          variant={
                            nextPending.state.effectiveStatus === "void"
                              ? "rose"
                              : nextPending.state.effectiveStatus === "grace" ||
                                nextPending.state.effectiveStatus === "due_today"
                              ? "amber"
                              : "teal"
                          }
                        >
                          {nextPending.state.effectiveStatus === "void"
                            ? `Svc #${nextPending.sv.number} Void · ₹100`
                            : nextPending.state.effectiveStatus === "grace"
                            ? `Svc #${nextPending.sv.number} Grace (${nextPending.state.graceDaysLeft}d left)`
                            : nextPending.state.effectiveStatus === "due_today"
                            ? `Svc #${nextPending.sv.number} Due Today`
                            : `Svc #${nextPending.sv.number}: ${formatShortDate(nextPending.sv.due_date)}`}
                        </Badge>
                      ) : scooties.length > 0 ? (
                        <Badge variant="emerald">All 3 services complete</Badge>
                      ) : null}

                      {nextLoan && (
                        <Badge variant="slate">
                          <Landmark className="h-3 w-3" />
                          EMI {formatShortDate(nextLoan.next_emi_date)}
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          {/* Desktop Table (lg+) */}
          <Card className="hidden lg:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Scooty &amp; Reg / Chassis</th>
                    <th className="py-3 px-4">Service Status</th>
                    <th className="py-3 px-4">Loan EMI</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map(({ customer, scooties, nextPending, nextLoan }) => (
                    <tr
                      key={customer.id}
                      className="hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-3.5 px-4 align-top">
                        <Link
                          href={`/customers/${customer.id}`}
                          className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                          {customer.name}
                        </Link>
                        <div className="text-xs text-slate-500 mt-0.5">{customer.phone}</div>
                        {customer.email && (
                          <div className="text-xs text-slate-400">{customer.email}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        {scooties.length === 0 ? (
                          <span className="text-xs text-slate-400">No scooty added yet</span>
                        ) : (
                          <div className="space-y-1">
                            {scooties.map((sc) => (
                              <div key={sc.id}>
                                <div className="font-medium text-slate-800">{sc.model}</div>
                                <div className="text-xs font-mono text-slate-500">
                                  {sc.reg_no || "No Reg"} · {sc.chassis_no || "No Chassis"}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        {nextPending ? (
                          <Badge
                            variant={
                              nextPending.state.effectiveStatus === "void"
                                ? "rose"
                                : nextPending.state.effectiveStatus === "grace" ||
                                  nextPending.state.effectiveStatus === "due_today"
                                ? "amber"
                                : "teal"
                            }
                          >
                            {nextPending.state.effectiveStatus === "void"
                              ? `Svc #${nextPending.sv.number} Void · ₹100`
                              : nextPending.state.effectiveStatus === "grace"
                              ? `Svc #${nextPending.sv.number} Grace (${nextPending.state.graceDaysLeft}d left)`
                              : nextPending.state.effectiveStatus === "due_today"
                              ? `Svc #${nextPending.sv.number} Due Today`
                              : `Svc #${nextPending.sv.number}: ${formatShortDate(nextPending.sv.due_date)}`}
                          </Badge>
                        ) : scooties.length > 0 ? (
                          <Badge variant="emerald">All services done</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        {nextLoan ? (
                          <div>
                            <div className="text-xs font-medium text-slate-800">
                              {nextLoan.company}
                            </div>
                            <div className="text-xs text-slate-500">
                              Next: {formatShortDate(nextLoan.next_emi_date)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No active loan</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/customers/${customer.id}`}>
                            Open
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Add Customer Modal */}
      <Dialog open={addCustomerOpen} onOpenChange={setAddCustomerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Customer</DialogTitle>
            <DialogDescription>
              Create a customer profile now and attach a scooty delivery anytime.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddCustomer} className="space-y-3.5">
            <div>
              <Label htmlFor="cust-name">Full Name *</Label>
              <Input
                id="cust-name"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Customer full name"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cust-phone">Phone *</Label>
                <Input
                  id="cust-phone"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98300 00000"
                />
              </div>
              <div>
                <Label htmlFor="cust-email">Email (optional)</Label>
                <Input
                  id="cust-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="cust-addr">Address</Label>
              <Input
                id="cust-addr"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Locality / City"
              />
            </div>
            <div>
              <Label htmlFor="cust-notes">Notes</Label>
              <Textarea
                id="cust-notes"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Preferences, reference..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddCustomerOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Customer"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
