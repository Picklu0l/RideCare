"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bike,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  Landmark,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  Star,
  Trash2,
  Wrench,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { REMINDER_TYPE_META, splitBilingualMessage } from "@/lib/templates";
import {
  buildWhatsAppUrl,
  formatDisplayDate,
  formatShortDate,
  nextMonthlyDateForDay,
} from "@/lib/utils";
import type { ServiceRecord } from "@/types/ridecare";

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    db,
    loading,
    today,
    updateCustomer,
    deleteCustomer,
    updateScootyKm,
    completeService,
    addLoan,
    advanceLoanEmi,
    closeLoan,
    createQuickReminder,
    openAddDeliveryForCustomer,
  } = useRideCare();

  const customer = useMemo(
    () => db.customers.find((c) => c.id === params.id),
    [db.customers, params.id]
  );

  const scooties = useMemo(
    () =>
      db.scooties
        .filter((s) => s.customer_id === params.id)
        .sort((a, b) => b.delivery_date.localeCompare(a.delivery_date)),
    [db.scooties, params.id]
  );

  const loans = useMemo(
    () => db.loans.filter((l) => l.customer_id === params.id),
    [db.loans, params.id]
  );

  const reminders = useMemo(
    () =>
      db.reminders
        .filter((r) => r.customer_id === params.id)
        .sort((a, b) => b.due_date.localeCompare(a.due_date)),
    [db.reminders, params.id]
  );

  // Edit Customer state
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // Inline notes
  const [notesDraft, setNotesDraft] = useState<string | null>(null);

  // Complete Service modal
  const [serviceModal, setServiceModal] = useState<ServiceRecord | null>(null);
  const [doneDate, setDoneDate] = useState(today);
  const [kmAtService, setKmAtService] = useState("");

  // Add Loan modal
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanCompany, setLoanCompany] = useState("Bajaj Finserv");
  const [loanRefId, setLoanRefId] = useState("");
  const [loanEmiDay, setLoanEmiDay] = useState("5");
  const [loanScootyId, setLoanScootyId] = useState("");

  // Scooty KM inline edit
  const [editingKmId, setEditingKmId] = useState<string | null>(null);
  const [kmInput, setKmInput] = useState("");

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!customer) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <p className="text-base font-semibold text-slate-800">Customer not found</p>
          <Button asChild variant="outline">
            <Link href="/customers">
              <ArrowLeft className="h-4 w-4" />
              Back to Customers
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const openEditProfile = () => {
    setEditName(customer.name);
    setEditPhone(customer.phone);
    setEditEmail(customer.email || "");
    setEditAddress(customer.address || "");
    setEditNotes(customer.notes || "");
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateCustomer(customer.id, {
      name: editName.trim(),
      phone: editPhone.trim(),
      email: editEmail.trim() || null,
      address: editAddress.trim() || null,
      notes: editNotes.trim(),
    });
    setEditOpen(false);
  };

  const handleDeleteCustomer = async () => {
    if (!window.confirm(`Delete ${customer.name} and all their scooties/services?`)) return;
    await deleteCustomer(customer.id);
    router.push("/customers");
  };

  const openServiceCompletion = (svc: ServiceRecord, currentKm: number) => {
    setServiceModal(svc);
    setDoneDate(today);
    setKmAtService(String(Math.max(currentKm, svc.km_target)));
  };

  const handleCompleteService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceModal) return;
    const computed = computeServiceState(serviceModal, doneDate);
    await completeService(serviceModal.id, {
      doneDate,
      kmAtService: Number(kmAtService) || serviceModal.km_target,
      markPaid: computed.effectiveStatus === "void",
    });
    setServiceModal(null);
  };

  const handleAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const emiDay = Math.min(31, Math.max(1, Number(loanEmiDay) || 5));
    await addLoan({
      customer_id: customer.id,
      scooty_id: loanScootyId || scooties[0]?.id || null,
      company: loanCompany,
      loan_ref_id: loanRefId,
      emi_day: emiDay,
      next_emi_date: nextMonthlyDateForDay(today, emiDay),
    });
    setLoanModalOpen(false);
    setLoanRefId("");
  };

  const handleQuickMessage = async (type: "booking_link" | "google_review_service") => {
    const rem = await createQuickReminder(customer.id, type, scooties[0]?.id);
    router.push(`/messages?highlight=${rem.id}`);
  };

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Top Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button asChild variant="outline" size="icon" className="shrink-0">
            <Link href="/customers" aria-label="Back to customers">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
              {customer.name}
            </h1>
            <p className="text-xs text-slate-500">
              Customer since {formatDisplayDate(customer.created_at)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={openEditProfile}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            size="sm"
            onClick={() => openAddDeliveryForCustomer(customer.id)}
          >
            <Plus className="h-4 w-4" />
            Add Scooty
          </Button>
        </div>
      </div>

      {/* Profile + Quick Actions Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle>Profile &amp; Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">
                  Phone
                </div>
                <div className="font-medium text-slate-900">{customer.phone}</div>
                <div className="flex items-center gap-2 mt-2">
                  <a
                    href={`tel:${customer.phone}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                  >
                    <Phone className="h-3 w-3" />
                    Call
                  </a>
                  <a
                    href={buildWhatsAppUrl(customer.phone, `Hello ${customer.name}, `)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                  >
                    <MessageCircle className="h-3 w-3" />
                    WhatsApp
                  </a>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">
                  Email (Auto-Cron)
                </div>
                <div className="font-medium text-slate-900 break-all">
                  {customer.email || "Not provided"}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                  <Mail className="h-3 w-3" />
                  {customer.email ? "Receives daily auto-emails" : "Skipped by email cron"}
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[11px] font-semibold uppercase text-slate-400 mb-1">
                  Address
                </div>
                <div className="text-xs sm:text-sm text-slate-700 flex items-start gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{customer.address || "No address saved"}</span>
                </div>
              </div>
            </div>

            {/* Editable Notes */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label className="mb-0">Owner Notes</Label>
                {notesDraft !== null && notesDraft !== customer.notes && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-xs"
                    onClick={async () => {
                      await updateCustomer(customer.id, { notes: notesDraft });
                      setNotesDraft(null);
                    }}
                  >
                    Save Notes
                  </Button>
                )}
              </div>
              <Textarea
                rows={2}
                value={notesDraft ?? customer.notes}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Customer preferences, slot timing, reminders..."
                className="min-h-[64px]"
              />
            </div>
          </CardContent>
        </Card>

        {/* Quick Send & Actions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Send EN+BN templates or manage record</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => handleQuickMessage("booking_link")}
            >
              <CalendarPlus className="h-4 w-4 text-teal-700" />
              Send Booking Link
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => handleQuickMessage("google_review_service")}
            >
              <Star className="h-4 w-4 text-indigo-600" />
              Request Google Review
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => {
                setLoanScootyId(scooties[0]?.id || "");
                setLoanModalOpen(true);
              }}
            >
              <Landmark className="h-4 w-4 text-amber-600" />
              Add Loan / EMI Schedule
            </Button>
            <div className="pt-2 border-t border-slate-100">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                onClick={handleDeleteCustomer}
              >
                <Trash2 className="h-4 w-4" />
                Delete Customer
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Scooties & 3-Step Service Timeline */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Bike className="h-5 w-5 text-teal-700" />
            Scooties &amp; Service Timeline ({scooties.length})
          </h2>
        </div>

        {scooties.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-600">No scooties linked to this customer yet.</p>
              <Button size="sm" onClick={() => openAddDeliveryForCustomer(customer.id)}>
                <Plus className="h-4 w-4" />
                Add Delivery
              </Button>
            </CardContent>
          </Card>
        ) : (
          scooties.map((scooty) => {
            const svcList = db.services
              .filter((s) => s.scooty_id === scooty.id)
              .sort((a, b) => a.number - b.number);

            return (
              <Card key={scooty.id}>
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base sm:text-lg">{scooty.model}</CardTitle>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                        <span className="font-mono font-medium text-slate-700">
                          Reg: {scooty.reg_no || "Pending"}
                        </span>
                        <span className="font-mono">
                          Chassis: {scooty.chassis_no || "—"}
                        </span>
                        <span>Delivered: {formatDisplayDate(scooty.delivery_date)}</span>
                      </div>
                    </div>

                    {/* Editable Last KM */}
                    <div className="flex items-center gap-2">
                      {editingKmId === scooty.id ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            value={kmInput}
                            onChange={(e) => setKmInput(e.target.value)}
                            className="h-8 w-24 text-xs"
                          />
                          <Button
                            size="sm"
                            className="h-8 px-2.5 text-xs"
                            onClick={async () => {
                              await updateScootyKm(scooty.id, Number(kmInput) || 0);
                              setEditingKmId(null);
                            }}
                          >
                            Save
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKmId(scooty.id);
                            setKmInput(String(scooty.last_km));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Wrench className="h-3 w-3 text-slate-500" />
                          Last KM: {scooty.last_km.toLocaleString("en-IN")} km
                          <Edit3 className="h-3 w-3 text-slate-400" />
                        </button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    {svcList.map((svc) => {
                      const st = computeServiceState(svc, today);
                      const isCompleted =
                        st.effectiveStatus === "done" || st.effectiveStatus === "paid";

                      return (
                        <div
                          key={svc.id}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                            st.effectiveStatus === "done"
                              ? "border-emerald-200 bg-emerald-50/40"
                              : st.effectiveStatus === "paid"
                              ? "border-slate-200 bg-slate-50"
                              : st.effectiveStatus === "void"
                              ? "border-rose-200 bg-rose-50/50"
                              : st.effectiveStatus === "grace" || st.effectiveStatus === "due_today"
                              ? "border-amber-200 bg-amber-50/50"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                Service #{svc.number}
                              </span>
                              {st.effectiveStatus === "done" && (
                                <Badge variant="emerald">Done · Free</Badge>
                              )}
                              {st.effectiveStatus === "paid" && (
                                <Badge variant="slate">Paid · ₹{svc.charge || 100}</Badge>
                              )}
                              {st.effectiveStatus === "void" && (
                                <Badge variant="rose">Void · ₹100</Badge>
                              )}
                              {st.effectiveStatus === "grace" && (
                                <Badge variant="amber">Grace · {st.graceDaysLeft}d left</Badge>
                              )}
                              {st.effectiveStatus === "due_today" && (
                                <Badge variant="amber">Due Today</Badge>
                              )}
                              {st.effectiveStatus === "upcoming" && (
                                <Badge variant="teal">Upcoming</Badge>
                              )}
                            </div>

                            <div className="text-xs text-slate-600 space-y-0.5 tabular-nums">
                              <div>
                                Due: <span className="font-medium">{formatDisplayDate(svc.due_date)}</span>
                              </div>
                              <div>
                                Target: <span className="font-medium">{svc.km_target} km</span> (or{" "}
                                {svc.number} mo)
                              </div>
                              {!isCompleted && (
                                <div className="text-slate-500">
                                  Grace ends: {formatShortDate(st.graceEndDate)}
                                </div>
                              )}
                              {isCompleted && svc.done_date && (
                                <div className="text-emerald-800 font-medium pt-0.5">
                                  Completed {formatDisplayDate(svc.done_date)}
                                  {svc.km_at_service ? ` at ${svc.km_at_service} km` : ""}
                                </div>
                              )}
                            </div>
                          </div>

                          {!isCompleted && (
                            <Button
                              size="sm"
                              variant={st.effectiveStatus === "void" ? "destructive" : "default"}
                              className="w-full"
                              onClick={() => openServiceCompletion(svc, scooty.last_km)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {st.effectiveStatus === "void"
                                ? "Mark Paid (₹100)"
                                : "Mark Service Done"}
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </section>

      {/* Loans & Message History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Loans */}
        <Card>
          <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-amber-600" />
                Loans &amp; EMI Dates ({loans.length})
              </CardTitle>
              <CardDescription>Tracks EMI date reminders only</CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLoanScootyId(scooties[0]?.id || "");
                setLoanModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Loan
            </Button>
          </CardHeader>
          <CardContent className="p-4">
            {loans.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No loan tracked for this customer.
              </p>
            ) : (
              <div className="space-y-3">
                {loans.map((loan) => (
                  <div
                    key={loan.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {loan.company}
                        </span>
                        <Badge variant={loan.status === "active" ? "amber" : "slate"}>
                          {loan.status === "active" ? "Active" : "Closed"}
                        </Badge>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 space-x-2">
                        {loan.loan_ref_id && <span>Ref: {loan.loan_ref_id}</span>}
                        <span>EMI Day: {loan.emi_day}</span>
                        <span>· Next: {formatDisplayDate(loan.next_emi_date)}</span>
                      </div>
                    </div>

                    {loan.status === "active" && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => advanceLoanEmi(loan.id)}
                        >
                          Next Month
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => closeLoan(loan.id)}
                        >
                          Close
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Message History */}
        <Card>
          <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MessageSquareText className="h-4 w-4 text-teal-700" />
                Message History ({reminders.length})
              </CardTitle>
              <CardDescription>Pending, sent, and skipped reminders</CardDescription>
            </div>
            <Link
              href="/messages"
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Open Messages
            </Link>
          </CardHeader>
          <CardContent className="p-4">
            {reminders.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No reminders generated yet.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {reminders.map((rem) => {
                  const meta = REMINDER_TYPE_META[rem.type];
                  const { en } = splitBilingualMessage(rem.message_text);
                  return (
                    <Link
                      key={rem.id}
                      href={`/messages?highlight=${rem.id}`}
                      className="block rounded-lg border border-slate-200 p-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={meta?.tone || "default"}>
                            {meta?.shortLabel || rem.type}
                          </Badge>
                          <Badge
                            variant={
                              rem.status === "sent"
                                ? "emerald"
                                : rem.status === "skipped"
                                ? "slate"
                                : "amber"
                            }
                          >
                            {rem.status === "sent" && rem.channel
                              ? `sent · ${rem.channel}`
                              : rem.status}
                          </Badge>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {formatShortDate(rem.due_date)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{en}</p>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Customer Profile</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <Label htmlFor="ep-name">Full Name</Label>
              <Input
                id="ep-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="ep-phone">Phone</Label>
                <Input
                  id="ep-phone"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="ep-email">Email</Label>
                <Input
                  id="ep-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label htmlFor="ep-addr">Address</Label>
              <Input
                id="ep-addr"
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ep-notes">Notes</Label>
              <Textarea
                id="ep-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Complete Service Modal */}
      <Dialog
        open={Boolean(serviceModal)}
        onOpenChange={(open) => !open && setServiceModal(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Complete Service #{serviceModal?.number}
            </DialogTitle>
            <DialogDescription>
              Records service date and odometer KM. Auto-schedules feedback and review reminders.
            </DialogDescription>
          </DialogHeader>
          {serviceModal && (
            <form onSubmit={handleCompleteService} className="space-y-4">
              {computeServiceState(serviceModal, doneDate).effectiveStatus === "void" && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  10-day grace period ended on{" "}
                  {formatDisplayDate(
                    computeServiceState(serviceModal, doneDate).graceEndDate
                  )}
                  . This service will be marked <strong>Paid (₹100)</strong>.
                </div>
              )}
              <div>
                <Label htmlFor="svc-done-date">Service Date</Label>
                <Input
                  id="svc-done-date"
                  type="date"
                  required
                  value={doneDate}
                  onChange={(e) => setDoneDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="svc-km">Odometer Reading (km)</Label>
                <Input
                  id="svc-km"
                  type="number"
                  min={0}
                  required
                  value={kmAtService}
                  onChange={(e) => setKmAtService(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setServiceModal(null)}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm Completion
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Loan Modal */}
      <Dialog open={loanModalOpen} onOpenChange={setLoanModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Loan EMI Schedule</DialogTitle>
            <DialogDescription>
              Tracks EMI date reminders (3d before, 1d before, on date).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddLoan} className="space-y-3">
            {scooties.length > 0 && (
              <div>
                <Label htmlFor="ln-scooty">Scooty</Label>
                <select
                  id="ln-scooty"
                  value={loanScootyId}
                  onChange={(e) => setLoanScootyId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {scooties.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.model} ({s.reg_no || "Pending"})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <Label htmlFor="ln-comp">Finance Company *</Label>
              <Input
                id="ln-comp"
                required
                value={loanCompany}
                onChange={(e) => setLoanCompany(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="ln-ref">Loan Ref ID</Label>
                <Input
                  id="ln-ref"
                  value={loanRefId}
                  onChange={(e) => setLoanRefId(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <Label htmlFor="ln-day">EMI Day (1–31)</Label>
                <Input
                  id="ln-day"
                  type="number"
                  min={1}
                  max={31}
                  required
                  value={loanEmiDay}
                  onChange={(e) => setLoanEmiDay(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setLoanModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Loan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
