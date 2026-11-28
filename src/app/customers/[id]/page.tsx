"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Bike,
  Check,
  CircleDashed,
  CircleSlash,
  Gauge,
  Landmark,
  PackageCheck,
  Wrench,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  PencilLine,
  Phone,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, EmptyState } from "@/components/ui/page";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { computeServiceState } from "@/lib/schedule";
import { describeService } from "@/lib/service-ui";
import { REMINDER_TYPE_META, splitBilingualMessage } from "@/lib/templates";
import { LoanFields, initialLoanForm, loanFormToInput, validateLoanForm } from "@/components/loan-fields";
import { LoanProgress } from "@/components/loan-progress";
import { formatRupees } from "@/lib/loan";
import { buildTimeline, type TimelineItem } from "@/lib/activity";
import {
  buildWhatsAppUrl,
  cn,
  dateInIndia,
  formatDisplayDate,
  formatShortDate,
} from "@/lib/utils";
import type { ServiceRecord } from "@/types/ridecare";

const ACTIVITY_LOOK: Record<
  TimelineItem["kind"],
  { icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  delivery: { icon: PackageCheck, tone: "bg-emerald-50 text-emerald-700" },
  service_done: { icon: Wrench, tone: "bg-emerald-50 text-emerald-700" },
  service_paid: { icon: Wrench, tone: "bg-amber-50 text-amber-700" },
  service_void: { icon: CircleSlash, tone: "bg-rose-50 text-rose-700" },
  service_due_km: { icon: Gauge, tone: "bg-amber-50 text-amber-700" },
  odometer: { icon: Gauge, tone: "bg-sky-50 text-sky-700" },
  loan_added: { icon: Landmark, tone: "bg-brand-soft text-brand" },
  emi_paid: { icon: BadgeCheck, tone: "bg-brand-soft text-brand" },
  loan_closed: { icon: BadgeCheck, tone: "bg-emerald-50 text-emerald-700" },
  message: { icon: MessageSquareText, tone: "bg-violet-50 text-violet-700" },
};

function formatClock(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight text-ink">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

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
    notify,
  } = useRideCare();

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
  const loan = useMemo(() => {
    const mine = db.loans.filter((l) => l.customer_id === params.id);
    return (
      mine.find((l) => l.status === "active") ??
      [...mine].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
    );
  }, [db.loans, params.id]);
  const reminders = useMemo(() => {
    const mine = db.reminders.filter((r) => r.customer_id === params.id);
    const ahead = mine
      .filter((r) => r.due_date >= today)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    const behind = mine
      .filter((r) => r.due_date < today)
      .sort((a, b) => b.due_date.localeCompare(a.due_date));
    return [...ahead, ...behind];
  }, [db.reminders, params.id, today]);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const timeline = useMemo(() => buildTimeline(db, params.id), [db, params.id]);
  const nextKmService = useMemo(
    () => services.find((svc) => svc.status === "pending"),
    [services]
  );

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const [serviceModal, setServiceModal] = useState<ServiceRecord | null>(null);
  const [doneDate, setDoneDate] = useState(today);
  const [kmAtService, setKmAtService] = useState("");

  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanForm, setLoanForm] = useState(() => initialLoanForm(today));

  const [kmInput, setKmInput] = useState("");

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  if (!customer) {
    return (
      <Card>
        <EmptyState
          title="Customer not found"
          description="They may have been deleted."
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
    if (!window.confirm(`Delete ${customer.name}, their scooty and all services?`)) return;
    await deleteCustomer(customer.id);
    router.push("/customers");
  };

  const openServiceCompletion = (svc: ServiceRecord) => {
    setServiceModal(svc);
    setDoneDate(today);
    setKmAtService(String(Math.max(scooty?.last_km ?? 0, svc.km_target)));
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
    const problem = validateLoanForm(loanForm);
    if (problem) {
      notify({ title: "Check the loan details", description: problem, variant: "error" });
      return;
    }
    await addLoan({
      ...loanFormToInput(loanForm),
      customer_id: customer.id,
      scooty_id: scooty?.id || null,
    });
    setLoanModalOpen(false);
    setLoanForm(initialLoanForm(today));
  };

  const handleQuickMessage = async (type: "booking_link" | "google_review_service") => {
    const rem = await createQuickReminder(customer.id, type, scooty?.id);
    router.push(`/messages?highlight=${rem.id}`);
  };

  const modalWillCharge =
    serviceModal && computeServiceState(serviceModal, doneDate).effectiveStatus === "void";

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <Button asChild variant="outline" size="icon" className="shrink-0 rounded-full">
            <Link href="/customers" aria-label="Back to customers">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <Avatar name={customer.name} className="hidden h-12 w-12 text-sm sm:flex" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[1.65rem] font-semibold leading-tight tracking-tight sm:text-[2rem]">
              {customer.name}
            </h1>
            <p className="text-[13px] text-muted">
              Customer since {formatDisplayDate(customer.created_at)}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={openEditProfile} className="self-start sm:self-auto">
          <PencilLine className="h-4 w-4" />
          Edit details
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5 xl:gap-6">
        <div className="space-y-5 xl:col-span-3 xl:space-y-6">
          {scooty ? (
            <Card className="overflow-hidden">
              <div className="relative overflow-hidden bg-side p-5 text-white sm:p-6">
                <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-brand/70 blur-3xl" />
                <div className="relative flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-side">
                      <Bike className="h-6 w-6" strokeWidth={2.1} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-2xl font-semibold leading-tight tracking-tight">
                        {scooty.model}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white px-2.5 py-1 font-mono text-[12.5px] font-bold tracking-wider text-side">
                          {scooty.reg_no || "REG PENDING"}
                        </span>
                        {scooty.chassis_no && (
                          <span className="font-mono text-[11px] text-[#9d9cbb]">
                            {scooty.chassis_no}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="relative mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/[0.07] px-4 py-3 ring-1 ring-inset ring-white/10">
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#9d9cbb]">
                      Delivered
                    </div>
                    <div className="mt-1 text-sm font-bold">{formatDisplayDate(scooty.delivery_date)}</div>
                  </div>
                  <div className="rounded-2xl bg-white/[0.07] px-4 py-3 ring-1 ring-inset ring-white/10">
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#9d9cbb]">
                      Odometer
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-sm font-bold">
                      <Gauge className="h-3.5 w-3.5" />
                      {scooty.last_km.toLocaleString("en-IN")} km
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#9d9cbb]">
                      {scooty.km_updated_at
                        ? `Updated ${formatDisplayDate(scooty.km_updated_at)}`
                        : "Not updated yet"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-b border-line p-5 sm:p-6">
                <SectionHeading
                  title="Odometer"
                  subtitle={
                    nextKmService && scooty.last_km >= nextKmService.km_target
                      ? `${nextKmService.km_target.toLocaleString("en-IN")} km reached, so free service ${nextKmService.number} is due now.`
                      : nextKmService
                      ? `${Math.max(nextKmService.km_target - scooty.last_km, 0).toLocaleString("en-IN")} km to free service ${nextKmService.number} (${nextKmService.km_target.toLocaleString("en-IN")} km). Reaching it makes that service due right away.`
                      : "All free services are settled."
                  }
                />
                <form
                  className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const km = Number(kmInput);
                    if (!Number.isFinite(km) || kmInput.trim() === "" || km < 0) {
                      notify({ title: "Enter the current km", variant: "error" });
                      return;
                    }
                    await updateScootyKm(scooty.id, Math.round(km));
                    setKmInput("");
                  }}
                >
                  <div className="flex-1 sm:max-w-xs">
                    <Label htmlFor="odo-km">Set current km</Label>
                    <Input
                      id="odo-km"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder={`Last: ${scooty.last_km.toLocaleString("en-IN")} km`}
                      value={kmInput}
                      onChange={(e) => setKmInput(e.target.value)}
                    />
                  </div>
                  <Button type="submit" className="h-11 sm:h-10">
                    <Gauge className="h-4 w-4" />
                    Update km
                  </Button>
                </form>
                <p className="mt-2.5 text-xs text-muted">
                  Last reading {scooty.last_km.toLocaleString("en-IN")} km
                  {scooty.km_updated_at ? ` on ${formatDisplayDate(scooty.km_updated_at)}` : ""}.
                </p>
              </div>

              <div className="p-5 sm:p-6">
                <SectionHeading
                  title="Free services"
                  subtitle="1, 2 and 3 months after delivery · 10-day grace · ₹100 after that"
                />
                <ol className="mt-5 space-y-3">
                  {services.map((svc) => {
                    const d = describeService(svc, today);
                    const settled = svc.status === "done" || svc.status === "paid";
                    return (
                      <li
                        key={svc.id}
                        className={cn(
                          "rounded-2xl border p-4 sm:p-5",
                          d.state.effectiveStatus === "void"
                            ? "border-rose-200 bg-rose-50/50"
                            : d.state.effectiveStatus === "due_today" ||
                              d.state.effectiveStatus === "grace"
                            ? "border-amber-300/70 bg-accent-soft/60"
                            : "border-line bg-surface-2/60"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                          <div className="flex items-center gap-3.5">
                            <div
                              className={cn(
                                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold",
                                settled
                                  ? "bg-emerald-600 text-white"
                                  : "bg-surface text-ink ring-1 ring-inset ring-line-strong"
                              )}
                            >
                              {settled ? <Check className="h-5 w-5" /> : svc.number}
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[15px] font-bold">Service {svc.number}</span>
                                <Badge variant={d.variant}>{d.label}</Badge>
                              </div>
                              <div className="mt-1 text-[13px] text-muted">
                                {settled && svc.done_date
                                  ? `Done ${formatDisplayDate(svc.done_date)} at ${(svc.km_at_service ?? 0).toLocaleString("en-IN")} km`
                                  : `Due ${formatDisplayDate(svc.due_date)} · ${svc.km_target.toLocaleString("en-IN")} km`}
                              </div>
                              {!settled && (
                                <div className="mt-0.5 text-xs text-faint">
                                  Grace ends {formatDisplayDate(d.state.graceEndDate)}
                                </div>
                              )}
                            </div>
                          </div>
                          {!settled && (
                            <Button
                              size="sm"
                              variant={d.state.effectiveStatus === "upcoming" ? "outline" : "default"}
                              onClick={() => openServiceCompletion(svc)}
                            >
                              <Check className="h-4 w-4" />
                              {d.state.effectiveStatus === "void" ? "Mark paid ₹100" : "Mark done"}
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </Card>
          ) : (
            <Card>
              <EmptyState title="No scooty on file" description="This customer has no delivery yet." />
            </Card>
          )}
        </div>

        <div className="space-y-5 xl:col-span-2 xl:space-y-6">
          <Card className="p-5 sm:p-6">
            <SectionHeading title="Contact" />
            <dl className="mt-4 space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Phone className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Phone</dt>
                  <dd className="mt-0.5 text-[15px] font-bold">{customer.phone}</dd>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a
                      href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg pointer-coarse:h-11 border border-line-strong bg-surface px-3 text-xs font-semibold hover:bg-surface-2"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <a
                      href={buildWhatsAppUrl(customer.phone, `Hello ${customer.name},`)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg pointer-coarse:h-11 bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Mail className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Email</dt>
                  <dd className="mt-0.5 break-all text-sm font-semibold">
                    {customer.email || <span className="font-normal text-faint">Not provided</span>}
                  </dd>
                </div>
              </div>
              {customer.address && (
                <div className="flex items-start gap-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Address</dt>
                    <dd className="mt-0.5 text-sm font-semibold leading-relaxed">{customer.address}</dd>
                  </div>
                </div>
              )}
            </dl>
            {customer.notes && (
              <p className="mt-5 rounded-xl bg-accent-soft px-4 py-3 text-[13px] leading-relaxed text-accent-ink">
                {customer.notes}
              </p>
            )}
            <div className="mt-5 grid grid-cols-1 gap-2 border-t border-line pt-5 sm:grid-cols-2 xl:grid-cols-1">
              <Button variant="secondary" size="sm" onClick={() => handleQuickMessage("booking_link")}>
                <MessageSquareText className="h-4 w-4" />
                Send booking link
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleQuickMessage("google_review_service")}
              >
                <Star className="h-4 w-4" />
                Ask for Google review
              </Button>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionHeading
              title="Loan EMI"
              subtitle={loan ? undefined : "No loan on file"}
              action={
                !loan || loan.status === "closed" ? (
                  <Button size="sm" variant="outline" onClick={() => setLoanModalOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                ) : undefined
              }
            />
            {loan && (
              <div className="mt-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                    <Landmark className="h-[18px] w-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-[15px] font-bold">{loan.company}</div>
                      {loan.status === "closed" && <Badge variant="emerald">Closed</Badge>}
                    </div>
                    <div className="text-[13px] text-muted">
                      <span className="font-bold tabular-nums text-ink">
                        {formatRupees(loan.emi_amount)}
                      </span>{" "}
                      a month · {loan.tenure_months} months
                    </div>
                  </div>
                </div>
                <LoanProgress loan={loan} className="mt-4" />
                <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <dt className="text-xs font-semibold text-muted">Started</dt>
                    <dd className="mt-0.5 font-bold">{formatDisplayDate(loan.start_date)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted">
                      {loan.status === "closed" ? "Last EMI" : "Next EMI"}
                    </dt>
                    <dd className="mt-0.5 font-bold">{formatDisplayDate(loan.next_emi_date)}</dd>
                  </div>
                </dl>
                {loan.status === "active" ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => advanceLoanEmi(loan.id)}>
                      <ArrowRight className="h-4 w-4" />
                      Mark EMI paid
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => closeLoan(loan.id)}>
                      Close loan
                    </Button>
                  </div>
                ) : (
                  <p className="mt-4 text-[13px] text-muted">
                    All EMIs are paid. EMI reminders have stopped.
                  </p>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="p-5 sm:p-6">
          <SectionHeading
            title="Activity"
            subtitle="Delivery, services, odometer, loan and messages in time order, newest first"
          />
        </div>
        {timeline.length === 0 ? (
          <EmptyState icon={<CircleDashed className="h-5 w-5" />} title="No activity yet" />
        ) : (
          <ol className="border-t border-line px-5 py-2 sm:px-6">
            {(showAllActivity ? timeline : timeline.slice(0, 8)).map((item, idx, list) => {
              const look = ACTIVITY_LOOK[item.kind];
              const Icon = look.icon;
              const day = item.hasTime ? dateInIndia(item.at) : item.at.slice(0, 10);
              return (
                <li key={item.id} className="relative flex gap-3.5 py-3.5">
                  {idx < list.length - 1 && (
                    <span className="absolute bottom-0 left-[17px] top-[3.1rem] w-px bg-line" />
                  )}
                  <span
                    className={cn(
                      "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      look.tone
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="text-[14px] font-bold text-ink">{item.title}</span>
                      <span className="text-xs tabular-nums text-muted">
                        {formatDisplayDate(day)}
                        {item.hasTime ? `, ${formatClock(item.at)}` : ""}
                      </span>
                    </div>
                    {item.detail && (
                      <p className="mt-0.5 break-words text-[13px] text-muted">{item.detail}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {timeline.length > 8 && (
          <button
            type="button"
            onClick={() => setShowAllActivity((v) => !v)}
            className="h-12 w-full cursor-pointer border-t border-line text-[13px] font-bold text-brand hover:bg-surface-2"
          >
            {showAllActivity ? "Show fewer" : `Show all ${timeline.length}`}
          </button>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="p-5 sm:p-6">
          <SectionHeading
            title="Message history"
            subtitle={`${reminders.length} messages scheduled or sent for ${customer.name.split(" ")[0]}`}
            action={
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link href="/messages">
                  Open messages
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            }
          />
        </div>
        {reminders.length === 0 ? (
          <EmptyState icon={<CircleDashed className="h-5 w-5" />} title="No messages yet" />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {(showAllHistory ? reminders : reminders.slice(0, 6)).map((rem) => {
              const meta = REMINDER_TYPE_META[rem.type];
              const { en } = splitBilingualMessage(rem.message_text);
              const future = rem.due_date > today;
              return (
                <li key={rem.id}>
                  <Link
                    href={`/messages?highlight=${rem.id}`}
                    className="flex items-start gap-4 px-5 py-4 transition-colors hover:bg-surface-2 sm:px-6"
                  >
                    <div className="w-14 shrink-0 text-center">
                      <div className="font-display text-xl font-semibold leading-none tabular-nums">
                        {Number(rem.due_date.slice(8, 10))}
                      </div>
                      <div className="mt-1 text-[10.5px] font-bold uppercase tracking-wider text-muted">
                        {formatShortDate(rem.due_date).replace(/^\d+\s/, "")}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.tone}>{meta.label}</Badge>
                        {rem.status === "sent" && <Badge variant="emerald">Sent</Badge>}
                        {rem.status === "skipped" && <Badge variant="slate">Skipped</Badge>}
                        {rem.status === "pending" && future && <Badge variant="outline">Scheduled</Badge>}
                        {rem.status === "pending" && !future && <Badge variant="amber">To send</Badge>}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-2">{en}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {reminders.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAllHistory((v) => !v)}
            className="w-full cursor-pointer border-t border-line py-3.5 text-[13px] font-bold text-brand hover:bg-surface-2"
          >
            {showAllHistory ? "Show fewer" : `Show all ${reminders.length}`}
          </button>
        )}
      </Card>

      <div className="flex justify-center pb-2">
        <button
          type="button"
          onClick={handleDeleteCustomer}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-50"
        >
          <Trash2 className="h-4 w-4" />
          Delete customer
        </button>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit details</DialogTitle>
            <DialogDescription>Changes sync to every device.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <Label htmlFor="e-name">Full name</Label>
              <Input id="e-name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="e-phone">Phone</Label>
                <Input id="e-phone" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="e-email">Email</Label>
                <Input id="e-email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
              </div>
            </div>
            <div>
              <Label htmlFor="e-address">Address</Label>
              <Input id="e-address" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="e-notes">Notes</Label>
              <Textarea id="e-notes" rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="ghost" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(serviceModal)} onOpenChange={(o) => !o && setServiceModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Service {serviceModal?.number} visit</DialogTitle>
            <DialogDescription>
              Feedback and Google review messages are scheduled automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCompleteService} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="s-date">Service date</Label>
                <Input id="s-date" type="date" value={doneDate} onChange={(e) => setDoneDate(e.target.value)} required />
              </div>
              <div>
                <Label htmlFor="s-km">Odometer (km)</Label>
                <Input id="s-km" type="number" inputMode="numeric" value={kmAtService} onChange={(e) => setKmAtService(e.target.value)} required />
              </div>
            </div>
            {modalWillCharge && (
              <p className="rounded-xl bg-rose-50 px-4 py-3 text-[13px] font-semibold text-rose-700">
                The grace period is over, so this visit is recorded as paid (₹100).
              </p>
            )}
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="ghost" onClick={() => setServiceModal(null)}>
                Cancel
              </Button>
              <Button type="submit">Save visit</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={loanModalOpen} onOpenChange={setLoanModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add loan EMI</DialogTitle>
<DialogDescription>
              Reminders go out 3 days, 1 day and on the EMI date, with the amount and company.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddLoan} className="space-y-4">
            <LoanFields idPrefix="l" value={loanForm} onChange={setLoanForm} showPaid />
            <div className="flex justify-end gap-2.5">
              <Button type="button" variant="ghost" onClick={() => setLoanModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add loan</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
