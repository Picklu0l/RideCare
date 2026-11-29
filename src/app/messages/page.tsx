"use client";

import React, { Suspense, memo, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Mail,
  MessageCircle,
  MessageSquare,
  MessageSquareText,
  Pencil,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, EmptyState, PageHeader } from "@/components/ui/page";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  buildCombinedMessage,
  getReminderMeta,
  joinBilingualMessage,
  splitBilingualMessage,
  type ReminderGroup,
} from "@/lib/templates";
import { FESTIVAL_PRESETS } from "@/lib/festivals";
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  cn,
  daysBetween,
  estimateSms,
  parseISODate,
} from "@/lib/utils";
import type { Customer, Loan, Reminder, Scooty } from "@/types/ridecare";
import { formatRupees, loanProgressLabel } from "@/lib/loan";
import { bucketReminders, usedChannels } from "@/lib/reminder-channels";

const DAYS_PER_PAGE = 7;

type MessageTab = "send" | "upcoming" | "sent" | "all";
type GroupFilter = "all" | ReminderGroup;

const GROUP_FILTERS: Array<{ key: GroupFilter; label: string }> = [
  { key: "all", label: "Everything" },
  { key: "delivery", label: "Delivery" },
  { key: "service", label: "Services" },
  { key: "emi", label: "EMI" },
  { key: "feedback", label: "Feedback & reviews" },
  { key: "wishes", label: "Wishes" },
];

const ACTION_BASE =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-colors pointer-coarse:h-11";
const WHATSAPP_CLASS = cn(ACTION_BASE, "bg-emerald-700 text-white shadow-soft hover:bg-emerald-800");
const SMS_CLASS = cn(ACTION_BASE, "border border-line-strong bg-surface text-ink hover:bg-surface-2");

function dayHeading(date: string, today: string): { title: string; sub: string; tone: string } {
  const diff = daysBetween(today, date);
  const sub = new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(parseISODate(date));

  if (diff === 0) return { title: "Today", sub, tone: "bg-accent text-side" };
  if (diff === 1) return { title: "Tomorrow", sub, tone: "bg-brand-soft text-brand" };
  if (diff === -1) return { title: "Yesterday", sub, tone: "bg-rose-50 text-rose-700" };
  if (diff < 0) return { title: `${-diff} days ago`, sub, tone: "bg-rose-50 text-rose-700" };
  return { title: `In ${diff} days`, sub, tone: "bg-brand-soft text-brand" };
}

interface Cluster {
  key: string;
  customerId: string;
  items: Reminder[];
}

function clusterByCustomer(
  items: Reminder[],
  customerMap: Map<string, Customer>
): Cluster[] {
  const map = new Map<string, Reminder[]>();
  for (const r of items) {
    const arr = map.get(r.customer_id);
    if (arr) arr.push(r);
    else map.set(r.customer_id, [r]);
  }
  return [...map.entries()]
    .sort(([a], [b]) =>
      (customerMap.get(a)?.name ?? "").localeCompare(customerMap.get(b)?.name ?? "")
    )
    .map(([customerId, list]) => ({
      key: customerId,
      customerId,
      items: [...list].sort((a, b) => a.type.localeCompare(b.type)),
    }));
}

interface RowProps {
  rem: Reminder;
  customer: Customer | undefined;
  loan: Loan | undefined;
  highlighted: boolean;
  editing: boolean;
  draftEn: string;
  draftBn: string;
  setDraftEn: (v: string) => void;
  setDraftBn: (v: string) => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  emailing: boolean;
  onEmail: () => void;
  onOpen: (channel: "whatsapp" | "sms") => void;
  onStatus: (status: "sent" | "skipped" | "pending") => void;
}

function ReminderRowImpl({
  rem,
  customer,
  loan,
  highlighted,
  editing,
  draftEn,
  draftBn,
  setDraftEn,
  setDraftBn,
  onEdit,
  onCancelEdit,
  onSaveEdit,
  emailing,
  onEmail,
  onOpen,
  onStatus,
}: RowProps) {
  const meta = getReminderMeta(rem.type);
  const { en, bn } = splitBilingualMessage(rem.message_text);
  const settled = rem.status !== "pending";
  const used = usedChannels(rem);
  const smsEstimate = estimateSms(
    editing ? joinBilingualMessage(draftEn, draftBn) : rem.message_text
  );

  return (
    <div
      id={`reminder-${rem.id}`}
      className={cn(
        "px-4 py-4 sm:px-5",
        highlighted && "bg-brand-soft/40",
        settled && "opacity-80"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <Badge variant={meta.tone}>{meta.label}</Badge>
            {rem.status === "sent" && <Badge variant="emerald">Marked sent</Badge>}
            {rem.status === "skipped" && <Badge variant="slate">Skipped</Badge>}
            {used.map((u) => (
              <Badge
                key={u.channel}
                variant={u.channel === "email" ? "emerald" : "sky"}
                data-channel-badge={u.channel}
              >
                {u.label}
              </Badge>
            ))}
          </div>
          {loan && (
            <div className="mt-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink">
              <span>{loan.company}</span>
              <span className="tabular-nums">{formatRupees(loan.emi_amount)}</span>
              <span className="tabular-nums">{loanProgressLabel(loan)}</span>
            </div>
          )}
        </div>
        {!editing && (
          <button
            type="button"
            title="Edit message"
            aria-label="Edit message"
            onClick={onEdit}
            className="-mr-1 -mt-1 flex h-10 w-10 shrink-0 pointer-coarse:h-11 pointer-coarse:w-11 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-ink/5 hover:text-ink"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-3">
        {editing ? (
          <div className="space-y-3 rounded-2xl bg-surface-2 p-4 ring-1 ring-inset ring-line">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div>
                <Label htmlFor={`edit-en-${rem.id}`}>English</Label>
                <Textarea
                  id={`edit-en-${rem.id}`}
                  rows={4}
                  value={draftEn}
                  onChange={(e) => setDraftEn(e.target.value)}
                  className="text-base leading-relaxed sm:text-sm"
                />
              </div>
              <div>
                <Label htmlFor={`edit-bn-${rem.id}`}>বাংলা</Label>
                <Textarea
                  id={`edit-bn-${rem.id}`}
                  rows={4}
                  value={draftBn}
                  onChange={(e) => setDraftBn(e.target.value)}
                  className="bn-text text-base leading-relaxed sm:text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-muted">
                SMS estimate: {smsEstimate.parts} part{smsEstimate.parts === 1 ? "" : "s"} ({smsEstimate.encoding}, {smsEstimate.units} chars)
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={onCancelEdit}>
                  Cancel
                </Button>
                <Button size="sm" onClick={onSaveEdit}>
                  Save text
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-surface-2 ring-1 ring-inset ring-line lg:grid-cols-2">
            <div className="p-4">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                English
              </div>
              <p className="whitespace-pre-line break-words text-[13.5px] leading-relaxed text-ink">
                {en}
              </p>
            </div>
            {bn && (
              <div className="border-t border-line p-4 lg:border-l lg:border-t-0">
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                  বাংলা
                </div>
                <p className="bn-text whitespace-pre-line break-words text-[13.5px] text-ink">
                  {bn}
                </p>
              </div>
            )}
          </div>
        )}
        {!editing && smsEstimate.parts > 2 && (
          <p className="mt-1.5 text-[11px] font-medium text-muted">
            Long SMS: {smsEstimate.parts} {smsEstimate.encoding} parts ({smsEstimate.units} chars) — WhatsApp or Email works better for long messages.
          </p>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {customer?.phone && (
            <>
              <a
                href={buildWhatsAppUrl(customer.phone, rem.message_text)}
                target="_blank"
                rel="noreferrer"
                onClick={() => onOpen("whatsapp")}
                className={WHATSAPP_CLASS}
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
              <a
                href={buildSmsUrl(customer.phone, rem.message_text)}
                onClick={() => onOpen("sms")}
                className={SMS_CLASS}
              >
                <MessageSquare className="h-4 w-4 text-muted" />
                SMS
              </a>
            </>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-10 pointer-coarse:h-11"
            disabled={!customer?.email || emailing}
            title={
              customer?.email ? `Send email to ${customer.email}` : "Customer has no email address"
            }
            onClick={onEmail}
          >
            <Mail className="h-4 w-4 text-brand" />
            {emailing ? "Sending…" : "Email"}
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {rem.status === "pending" ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                className="h-10 pointer-coarse:h-11"
                onClick={() => onStatus("sent")}
              >
                <Check className="h-4 w-4" />
                Mark sent
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-10 pointer-coarse:h-11"
                onClick={() => onStatus("skipped")}
              >
                <SkipForward className="h-4 w-4" />
                Skip
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="h-10 pointer-coarse:h-11"
              onClick={() => onStatus("pending")}
            >
              <RotateCcw className="h-4 w-4" />
              Reopen
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Rows re-render only when their own data changes. The handler props are rebuilt on every page
 * render but only close over this row's reminder and stable provider functions, so they are
 * ignored here; the drafts matter only while this row is being edited.
 */
const ReminderRow = memo(ReminderRowImpl, (a, b) =>
  a.rem === b.rem &&
  a.customer === b.customer &&
  a.loan === b.loan &&
  a.highlighted === b.highlighted &&
  a.editing === b.editing &&
  a.emailing === b.emailing &&
  (!a.editing || (a.draftEn === b.draftEn && a.draftBn === b.draftBn))
);

function MessagesContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");

  const {
    db,
    loading,
    today,
    updateReminderText,
    markRemindersStatus,
    markRemindersOpened,
    sendReminderEmail,
    sendCombinedReminderEmail,
    scheduleFestivalWish,
  } = useRideCare();

  const [tabChoice, setTabChoice] = useState<MessageTab | null>(null);
  const [group, setGroup] = useState<GroupFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEn, setDraftEn] = useState("");
  const [draftBn, setDraftBn] = useState("");
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [sendingCombinedKey, setSendingCombinedKey] = useState<string | null>(null);
  const [combinedOpen, setCombinedOpen] = useState<Set<string>>(new Set());
  const [dayLimit, setDayLimit] = useState(DAYS_PER_PAGE);

  // Guided Morning Stepper state
  const [stepperOpen, setStepperOpen] = useState(false);
  const [stepperQueueIds, setStepperQueueIds] = useState<string[]>([]);
  const [stepperIdx, setStepperIdx] = useState(0);
  const [stepperSentCount, setStepperSentCount] = useState(0);
  const [stepperEmailing, setStepperEmailing] = useState(false);
  const [stepperBusy, setStepperBusy] = useState(false);
  const [stepperEditing, setStepperEditing] = useState(false);
  const [stepperDraftEn, setStepperDraftEn] = useState("");
  const [stepperDraftBn, setStepperDraftBn] = useState("");
  const scrolledHighlightRef = useRef<string | null>(null);

  // Festival Wish Scheduler state
  const [festivalOpen, setFestivalOpen] = useState(false);
  const [festivalPresetKey, setFestivalPresetKey] = useState(FESTIVAL_PRESETS[0].id);
  const [festivalName, setFestivalName] = useState(FESTIVAL_PRESETS[0].name);
  const [festivalDate, setFestivalDate] = useState(today);
  const [festivalAudience, setFestivalAudience] = useState<"all" | "active_loan" | "recent_90d">("all");
  const [festivalEn, setFestivalEn] = useState(FESTIVAL_PRESETS[0].text_en);
  const [festivalBn, setFestivalBn] = useState(FESTIVAL_PRESETS[0].text_bn);
  const [schedulingFestival, setSchedulingFestival] = useState(false);

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );
  const loanById = useMemo(() => new Map(db.loans.map((l) => [l.id, l])), [db.loans]);
  const scootyByCustomer = useMemo(
    () => new Map<string, Scooty>(db.scooties.map((s) => [s.customer_id, s])),
    [db.scooties]
  );
  const reminderById = useMemo(
    () => new Map(db.reminders.map((r) => [r.id, r])),
    [db.reminders]
  );

  const highlighted = highlightId ? db.reminders.find((r) => r.id === highlightId) : undefined;
  const autoTab: MessageTab = highlighted
    ? highlighted.status !== "pending"
      ? "sent"
      : highlighted.due_date > today
      ? "upcoming"
      : "send"
    : "send";
  const tab = tabChoice ?? autoTab;

  useEffect(() => {
    if (!highlightId || loading) return;
    if (scrolledHighlightRef.current === highlightId) return;
    const el = document.getElementById(`reminder-${highlightId}`);
    if (!el) return;
    scrolledHighlightRef.current = highlightId;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightId, loading, tab]);

  const buckets = useMemo(
    () =>
      bucketReminders(
        db.reminders.filter((r) => group === "all" || getReminderMeta(r.type).group === group),
        today
      ),
    [db.reminders, group, today]
  );

  const totals = useMemo(() => {
    const all = bucketReminders(db.reminders, today);
    return {
      send: all.send.length,
      upcoming: all.upcoming.length,
      sent: all.done.length,
      all: db.reminders.length,
    };
  }, [db.reminders, today]);

  const dueQueue = useMemo(
    () =>
      [...buckets.send].sort(
        (a, b) =>
          b.due_date.localeCompare(a.due_date) ||
          (customerMap.get(a.customer_id)?.name ?? "").localeCompare(
            customerMap.get(b.customer_id)?.name ?? ""
          )
      ),
    [buckets.send, customerMap]
  );

  const visible = useMemo(() => {
    let list: Reminder[];
    if (tab === "send") list = buckets.send;
    else if (tab === "upcoming") list = buckets.upcoming;
    else if (tab === "sent") list = buckets.done;
    else list = [...buckets.send, ...buckets.upcoming, ...buckets.done];
    return list;
  }, [buckets, tab]);

  const days = useMemo(() => {
    const map = new Map<string, Reminder[]>();
    for (const r of visible) {
      const arr = map.get(r.due_date);
      if (arr) arr.push(r);
      else map.set(r.due_date, [r]);
    }
    const ascending = tab === "upcoming";
    return [...map.entries()]
      .sort(([a], [b]) => (ascending ? a.localeCompare(b) : b.localeCompare(a)))
      .map(([date, items]) => ({ date, clusters: clusterByCustomer(items, customerMap) }));
  }, [visible, tab, customerMap]);

  if (loading) {
    return (
      <div className="space-y-6 sm:space-y-7">
        <PageHeader
          title="Messages"
          subtitle="Every reminder on its own date, grouped by customer, in English and বাংলা. Using WhatsApp, SMS or email only adds a badge. A reminder leaves To send when you tap Mark sent or Skip."
        />
        <Skeleton className="h-11 w-full max-w-md" />
        <Skeleton className="h-60 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  const tabs: Array<{ key: MessageTab; label: string; count: number }> = [
    { key: "send", label: "To send", count: totals.send },
    { key: "upcoming", label: "Upcoming", count: totals.upcoming },
    { key: "sent", label: "Done", count: totals.sent },
    { key: "all", label: "All", count: totals.all },
  ];

  const toggleCombined = (key: string) =>
    setCombinedOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const startStepper = () => {
    const ids = dueQueue.map((r) => r.id);
    setStepperQueueIds(ids);
    setStepperIdx(0);
    setStepperSentCount(0);
    setStepperEditing(false);
    setStepperBusy(false);
    setStepperOpen(true);
  };

  const activeStepperRem =
    stepperIdx < stepperQueueIds.length ? reminderById.get(stepperQueueIds[stepperIdx]) : undefined;
  const activeStepperCustomer = activeStepperRem
    ? customerMap.get(activeStepperRem.customer_id)
    : undefined;
  const activeStepperScooty = activeStepperCustomer
    ? scootyByCustomer.get(activeStepperCustomer.id)
    : undefined;

  const advanceStepper = () => {
    setStepperEditing(false);
    setStepperIdx((i) => Math.min(i + 1, stepperQueueIds.length));
  };

  const handleSelectFestivalPreset = (id: string) => {
    setFestivalPresetKey(id);
    const preset = FESTIVAL_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setFestivalName(preset.id === "custom" ? "" : preset.name);
    setFestivalEn(preset.text_en);
    setFestivalBn(preset.text_bn);
  };

  const handleScheduleFestival = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!festivalName.trim() || !festivalDate || !festivalEn.trim()) return;
    setSchedulingFestival(true);
    try {
      await scheduleFestivalWish({
        festivalName: festivalName.trim(),
        dueDate: festivalDate,
        textEn: festivalEn,
        textBn: festivalBn,
        audience: festivalAudience,
      });
      setFestivalOpen(false);
    } finally {
      setSchedulingFestival(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-7">
      <PageHeader
        title="Messages"
        subtitle="Every reminder on its own date, grouped by customer, in English and বাংলা. Using WhatsApp, SMS or email only adds a badge. A reminder leaves To send when you tap Mark sent or Skip."
        actions={
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFestivalDate(today);
                setFestivalOpen(true);
              }}
            >
              <Sparkles className="h-4 w-4 text-accent-ink" />
              Festival wish
            </Button>
            {dueQueue.length > 0 && (
              <Button size="sm" variant="accent" onClick={startStepper}>
                <Play className="h-3.5 w-3.5" />
                Guided send ({dueQueue.length})
              </Button>
            )}
          </div>
        }
      />

      <div className="space-y-3.5">
        <div
          role="tablist"
          aria-label="Message status"
          className="scroll-hide -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => {
                setTabChoice(item.key);
                setDayLimit(DAYS_PER_PAGE);
              }}
              className={cn(
                "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full pointer-coarse:h-11 px-4 text-[13px] font-bold transition-all",
                tab === item.key
                  ? "bg-side text-white shadow-soft"
                  : "bg-surface text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-surface-2"
              )}
            >
              {item.label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10.5px] tabular-nums",
                  tab === item.key ? "bg-accent text-side" : "bg-ink/5 text-muted"
                )}
              >
                {item.count}
              </span>
            </button>
          ))}
        </div>

        <div className="scroll-hide -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {GROUP_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={group === f.key}
              onClick={() => {
                setGroup(f.key);
                setDayLimit(DAYS_PER_PAGE);
              }}
              className={cn(
                "inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg px-3.5 text-xs font-semibold transition-colors pointer-coarse:h-11",
                group === f.key
                  ? "bg-brand-soft text-brand"
                  : "text-muted hover:bg-ink/5 hover:text-ink"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {days.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MessageSquareText className="h-5 w-5" />}
            title={
              tab === "send"
                ? "You are all caught up"
                : "Nothing here"
            }
            description={
              tab === "send"
                ? "Messages appear on the day they are due. Check Upcoming to see what is scheduled."
                : "Try another tab or filter."
            }
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {days.slice(0, highlightId ? days.length : dayLimit).map(({ date, clusters }) => {
            const heading = dayHeading(date, today);
            const count = clusters.reduce((n, c) => n + c.items.length, 0);
            const pendingFestivalIds =
              tab === "sent"
                ? []
                : clusters
                    .flatMap((c) => c.items)
                    .filter((r) => r.type === "festival_wish" && r.status === "pending")
                    .map((r) => r.id);
            return (
              <section key={date} className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={cn(
                      "rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider",
                      heading.tone
                    )}
                  >
                    {heading.title}
                  </span>
                  <span className="text-[13px] font-semibold text-muted">{heading.sub}</span>
                  <span className="h-px flex-1 bg-line" />
                  {pendingFestivalIds.length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs text-muted hover:text-ink"
                      onClick={() => void markRemindersStatus(pendingFestivalIds, "skipped", null)}
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Skip {pendingFestivalIds.length} wishes
                    </Button>
                  )}
                  <span className="text-xs font-semibold tabular-nums text-faint">{count}</span>
                </div>

                <div className="space-y-3.5">
                  {clusters.map((cluster) => {
                    const customer = customerMap.get(cluster.customerId);
                    const scooty = scootyByCustomer.get(cluster.customerId);
                    const clusterKey = `${date}:${cluster.customerId}`;
                    const pending = cluster.items.filter((r) => r.status === "pending");
                    const canCombine = pending.length >= 2;
                    const combinedShown = canCombine && combinedOpen.has(clusterKey);
                    const combinedText = combinedShown
                      ? buildCombinedMessage(
                          customer?.name || "Customer",
                          db.settings.business_name || "RideCare Motors",
                          pending.map((r) => r.message_text)
                        )
                      : "";
                    const combined = combinedShown ? splitBilingualMessage(combinedText) : null;
                    const pendingIds = pending.map((r) => r.id);

                    return (
                      <Card key={clusterKey} className="overflow-hidden">
                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-line bg-surface-2/60 px-4 py-3.5 sm:px-5">
                          <Link
                            href={`/customers/${cluster.customerId}`}
                            className="group flex min-h-11 min-w-0 flex-[1_1_13rem] items-center gap-3.5"
                          >
                            <Avatar name={customer?.name || "?"} className="hidden sm:flex" />
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] font-bold text-ink group-hover:text-brand">
                                {customer?.name || "Customer"}
                              </span>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                {scooty && (
                                  <span className="font-semibold text-ink-2">
                                    {scooty.model}
                                  </span>
                                )}
                                <span>{customer?.phone || "No phone"}</span>
                              </div>
                            </div>
                          </Link>
                          {cluster.items.length > 1 && (
                            <Badge variant="outline">{cluster.items.length} messages</Badge>
                          )}
                          {canCombine && (
                            <Button
                              size="sm"
                              variant={combinedShown ? "secondary" : "outline"}
                              className="h-10 pointer-coarse:h-11"
                              aria-expanded={combinedShown}
                              onClick={() => toggleCombined(clusterKey)}
                            >
                              <Layers className="h-4 w-4" />
                              {combinedShown ? "Hide combined" : "Combine into one"}
                            </Button>
                          )}
                        </div>

                        {combined && customer && (
                          <div className="space-y-3 border-b border-line bg-brand-soft/40 px-4 py-4 sm:px-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-brand">
                                One combined message ({pending.length} reminders)
                              </div>
                              {(() => {
                                const sms = estimateSms(combinedText);
                                return sms.parts > 2 ? (
                                  <span className="text-[11px] font-medium text-muted">
                                    SMS: {sms.parts} {sms.encoding} parts ({sms.units} chars)
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-surface ring-1 ring-inset ring-line lg:grid-cols-2">
                              <div className="p-4">
                                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                                  English
                                </div>
                                <p className="whitespace-pre-line break-words text-[13.5px] leading-relaxed text-ink">
                                  {combined.en}
                                </p>
                              </div>
                              <div className="border-t border-line p-4 lg:border-l lg:border-t-0">
                                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                                  বাংলা
                                </div>
                                <p className="bn-text whitespace-pre-line break-words text-[13.5px] text-ink">
                                  {combined.bn}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {customer.phone && (
                                <>
                                  <a
                                    href={buildWhatsAppUrl(customer.phone, combinedText)}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={() => markRemindersOpened(pendingIds, "whatsapp")}
                                    className={WHATSAPP_CLASS}
                                  >
                                    <MessageCircle className="h-4 w-4" />
                                    WhatsApp combined
                                  </a>
                                  <a
                                    href={buildSmsUrl(customer.phone, combinedText)}
                                    onClick={() => markRemindersOpened(pendingIds, "sms")}
                                    className={SMS_CLASS}
                                  >
                                    <MessageSquare className="h-4 w-4 text-muted" />
                                    SMS combined
                                  </a>
                                </>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-10 pointer-coarse:h-11"
                                disabled={!customer.email || sendingCombinedKey === clusterKey}
                                onClick={async () => {
                                  setSendingCombinedKey(clusterKey);
                                  try {
                                    await sendCombinedReminderEmail(pendingIds, combinedText);
                                  } finally {
                                    setSendingCombinedKey(null);
                                  }
                                }}
                              >
                                <Mail className="h-4 w-4 text-brand" />
                                {sendingCombinedKey === clusterKey ? "Sending…" : "Email combined"}
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-10 pointer-coarse:h-11"
                                onClick={() => markRemindersStatus(pendingIds, "sent", null)}
                              >
                                <Check className="h-4 w-4" />
                                Mark all {pending.length} sent
                              </Button>
                            </div>
                          </div>
                        )}

                        <div className="divide-y divide-line">
                          {cluster.items.map((rem) => {
                            const loan =
                              getReminderMeta(rem.type).group === "emi" && rem.ref_id
                                ? loanById.get(rem.ref_id)
                                : undefined;
                            return (
                              <ReminderRow
                                key={rem.id}
                                rem={rem}
                                customer={customer}
                                loan={loan}
                                highlighted={highlightId === rem.id}
                                editing={editingId === rem.id}
                                draftEn={draftEn}
                                draftBn={draftBn}
                                setDraftEn={setDraftEn}
                                setDraftBn={setDraftBn}
                                onEdit={() => {
                                  const parts = splitBilingualMessage(rem.message_text);
                                  setEditingId(rem.id);
                                  setDraftEn(parts.en);
                                  setDraftBn(parts.bn);
                                }}
                                onCancelEdit={() => setEditingId(null)}
                                onSaveEdit={async () => {
                                  await updateReminderText(
                                    rem.id,
                                    joinBilingualMessage(draftEn, draftBn)
                                  );
                                  setEditingId(null);
                                }}
                                emailing={sendingEmailId === rem.id}
                                onEmail={async () => {
                                  setSendingEmailId(rem.id);
                                  try {
                                    await sendReminderEmail(rem.id);
                                  } finally {
                                    setSendingEmailId(null);
                                  }
                                }}
                                onOpen={(channel) => {
                                  if (rem.status === "pending") markRemindersOpened([rem.id], channel);
                                }}
                                onStatus={(status) => markRemindersStatus([rem.id], status, null)}
                              />
                            );
                          })}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {days.length > dayLimit && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                className="h-11"
                onClick={() => setDayLimit((n) => n + DAYS_PER_PAGE)}
              >
                Show {Math.min(DAYS_PER_PAGE, days.length - dayLimit)} more days
                <span className="text-muted">({days.length - dayLimit} left)</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Guided Morning WhatsApp Stepper */}
      {stepperOpen && (
      <Dialog open={stepperOpen} onOpenChange={setStepperOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {activeStepperRem
                ? `Guided send · ${stepperIdx + 1} of ${stepperQueueIds.length}`
                : "Morning queue complete"}
            </DialogTitle>
            <DialogDescription>
              {activeStepperRem
                ? "Use WhatsApp, SMS and email as many times as you need, then tap Mark sent or Skip to move to the next customer."
                : `Finished stepping through ${stepperQueueIds.length} reminders (${stepperSentCount} marked sent).`}
            </DialogDescription>
          </DialogHeader>

          {activeStepperRem && activeStepperCustomer ? (
            (() => {
              const meta = getReminderMeta(activeStepperRem.type);
              const { en, bn } = splitBilingualMessage(activeStepperRem.message_text);
              const pct = Math.round(((stepperIdx + 1) / Math.max(1, stepperQueueIds.length)) * 100);
              return (
                <div className="space-y-4">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-2 px-4 py-3 ring-1 ring-inset ring-line">
                    <div className="flex items-center gap-3">
                      <Avatar name={activeStepperCustomer.name} />
                      <div>
                        <div className="font-bold text-ink">{activeStepperCustomer.name}</div>
                        <div className="text-xs text-muted">
                          {activeStepperCustomer.phone}
                          {activeStepperScooty ? ` · ${activeStepperScooty.model}` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={meta.tone}>{meta.label}</Badge>
                      {!stepperEditing && (
                        <button
                          type="button"
                          title="Edit message"
                          aria-label="Edit message"
                          onClick={() => {
                            setStepperDraftEn(en);
                            setStepperDraftBn(bn);
                            setStepperEditing(true);
                          }}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {usedChannels(activeStepperRem).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {usedChannels(activeStepperRem).map((u) => (
                        <Badge
                          key={u.channel}
                          variant={u.channel === "email" ? "emerald" : "sky"}
                          data-channel-badge={u.channel}
                        >
                          {u.label}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {stepperEditing ? (
                    <div className="space-y-2.5 rounded-2xl bg-surface-2 p-3.5 ring-1 ring-inset ring-line">
                      <div>
                        <Label htmlFor="stepper-edit-en">English</Label>
                        <Textarea
                          id="stepper-edit-en"
                          rows={3}
                          value={stepperDraftEn}
                          onChange={(e) => setStepperDraftEn(e.target.value)}
                          className="text-sm leading-relaxed"
                        />
                      </div>
                      <div>
                        <Label htmlFor="stepper-edit-bn">বাংলা</Label>
                        <Textarea
                          id="stepper-edit-bn"
                          rows={3}
                          value={stepperDraftBn}
                          onChange={(e) => setStepperDraftBn(e.target.value)}
                          className="bn-text text-sm leading-relaxed"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={stepperBusy}
                          onClick={() => setStepperEditing(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={stepperBusy}
                          onClick={async () => {
                            setStepperBusy(true);
                            try {
                              await updateReminderText(
                                activeStepperRem.id,
                                joinBilingualMessage(stepperDraftEn, stepperDraftBn)
                              );
                              setStepperEditing(false);
                            } finally {
                              setStepperBusy(false);
                            }
                          }}
                        >
                          {stepperBusy ? "Saving…" : "Save text"}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="max-h-60 space-y-3 overflow-y-auto rounded-2xl bg-surface-2 p-4 ring-1 ring-inset ring-line">
                      <div>
                        <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                          English
                        </div>
                        <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink">
                          {en}
                        </p>
                      </div>
                      {bn && (
                        <div className="border-t border-line pt-3">
                          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                            বাংলা
                          </div>
                          <p className="bn-text whitespace-pre-line text-[13px] text-ink">{bn}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildWhatsAppUrl(activeStepperCustomer.phone, activeStepperRem.message_text)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => markRemindersOpened([activeStepperRem.id], "whatsapp")}
                      className={WHATSAPP_CLASS}
                    >
                      <MessageCircle className="h-4 w-4" />
                      Open WhatsApp
                    </a>
                    <a
                      href={buildSmsUrl(activeStepperCustomer.phone, activeStepperRem.message_text)}
                      onClick={() => markRemindersOpened([activeStepperRem.id], "sms")}
                      className={SMS_CLASS}
                    >
                      <MessageSquare className="h-4 w-4 text-muted" />
                      SMS
                    </a>
                    {activeStepperCustomer.email && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10"
                        disabled={stepperEmailing}
                        onClick={async () => {
                          setStepperEmailing(true);
                          try {
                            await sendReminderEmail(activeStepperRem.id);
                          } finally {
                            setStepperEmailing(false);
                          }
                        }}
                      >
                        <Mail className="h-4 w-4 text-brand" />
                        {stepperEmailing ? "Sending…" : "Email"}
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stepperIdx === 0 || stepperBusy}
                        onClick={() => {
                          setStepperEditing(false);
                          setStepperIdx((i) => Math.max(0, i - 1));
                        }}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Prev
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stepperBusy}
                        onClick={advanceStepper}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={stepperBusy || stepperEditing}
                        onClick={async () => {
                          setStepperBusy(true);
                          try {
                            await markRemindersStatus([activeStepperRem.id], "skipped", null);
                            advanceStepper();
                          } finally {
                            setStepperBusy(false);
                          }
                        }}
                      >
                        <SkipForward className="h-4 w-4" />
                        Skip
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={stepperBusy || stepperEditing}
                        onClick={async () => {
                          setStepperBusy(true);
                          try {
                            await markRemindersStatus(
                              [activeStepperRem.id],
                              "sent",
                              null
                            );
                            setStepperSentCount((c) => c + 1);
                            advanceStepper();
                          } finally {
                            setStepperBusy(false);
                          }
                        }}
                      >
                        <Check className="h-4 w-4" />
                        {stepperBusy ? "Saving…" : "Mark sent & next"}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Check className="h-6 w-6" />
              </div>
              <p className="text-sm text-muted">
                All items in this batch have been reviewed. You can reopen any skipped item from
                the Done tab anytime.
              </p>
              <Button onClick={() => setStepperOpen(false)}>Close</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      )}

      {/* Festival Wish Scheduler Dialog */}
      {festivalOpen && (
      <Dialog open={festivalOpen} onOpenChange={setFestivalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Schedule festival wish</DialogTitle>
            <DialogDescription>
              Queue bilingual English + বাংলা festival greetings in Messages for your customers.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleScheduleFestival} className="space-y-4">
            <div>
              <Label>Preset</Label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {FESTIVAL_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectFestivalPreset(p.id)}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                      festivalPresetKey === p.id
                        ? "bg-brand text-white"
                        : "bg-surface-2 text-ink-2 ring-1 ring-inset ring-line-strong hover:bg-surface"
                    )}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="fest-name">Festival name</Label>
                <Input
                  id="fest-name"
                  value={festivalName}
                  onChange={(e) => setFestivalName(e.target.value)}
                  placeholder="e.g. Poila Boishakh"
                  required
                />
              </div>
              <div>
                <Label htmlFor="fest-date">Send date</Label>
                <Input
                  id="fest-date"
                  type="date"
                  value={festivalDate}
                  onChange={(e) => setFestivalDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <Label htmlFor="fest-aud">Audience</Label>
              <select
                id="fest-aud"
                value={festivalAudience}
                onChange={(e) =>
                  setFestivalAudience(e.target.value as "all" | "active_loan" | "recent_90d")
                }
                className="mt-1 h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-sm font-medium text-ink"
              >
                <option value="all">All customers ({db.customers.length})</option>
                <option value="active_loan">Customers with active loans</option>
                <option value="recent_90d">Recent deliveries (last 3 months)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="fest-en">English</Label>
                <Textarea
                  id="fest-en"
                  rows={4}
                  value={festivalEn}
                  onChange={(e) => setFestivalEn(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="fest-bn">বাংলা</Label>
                <Textarea
                  id="fest-bn"
                  rows={4}
                  value={festivalBn}
                  onChange={(e) => setFestivalBn(e.target.value)}
                  className="bn-text"
                />
              </div>
            </div>
            <p className="text-[11.5px] text-muted">
              Tokens: <code className="font-mono">{"{customer_name}"}</code>,{" "}
              <code className="font-mono">{"{model}"}</code>, and{" "}
              <code className="font-mono">{"{business_name}"}</code>
            </p>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setFestivalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={schedulingFestival}>
                <Sparkles className="h-4 w-4" />
                {schedulingFestival ? "Scheduling…" : "Schedule wishes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      )}
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6 sm:space-y-7">
          <PageHeader
            title="Messages"
            subtitle="Every reminder on its own date, grouped by customer, in English and বাংলা. Using WhatsApp, SMS or email only adds a badge. A reminder leaves To send when you tap Mark sent or Skip."
          />
          <Skeleton className="h-60 w-full" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
