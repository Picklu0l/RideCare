"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Layers,
  Mail,
  MessageCircle,
  MessageSquare,
  MessageSquareText,
  Pencil,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, EmptyState, PageHeader } from "@/components/ui/page";
import {
  REMINDER_TYPE_META,
  buildCombinedMessage,
  splitBilingualMessage,
  type ReminderGroup,
} from "@/lib/templates";
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  cn,
  dateInIndia,
  daysBetween,
  parseISODate,
} from "@/lib/utils";
import type { Customer, Loan, Reminder, Scooty } from "@/types/ridecare";
import { formatRupees, loanProgressLabel } from "@/lib/loan";

const DAYS_PER_PAGE = 7;

type MessageTab = "send" | "opened" | "upcoming" | "sent" | "all";
type GroupFilter = "all" | ReminderGroup;

const GROUP_FILTERS: Array<{ key: GroupFilter; label: string }> = [
  { key: "all", label: "Everything" },
  { key: "delivery", label: "Delivery" },
  { key: "service", label: "Services" },
  { key: "emi", label: "EMI" },
  { key: "feedback", label: "Feedback & reviews" },
];

const ACTION_BASE =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold transition-colors pointer-coarse:h-11";
const WHATSAPP_CLASS = cn(ACTION_BASE, "bg-emerald-600 text-white shadow-soft hover:bg-emerald-700");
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
  today: string;
  highlighted: boolean;
  editing: boolean;
  draftText: string;
  setDraftText: (v: string) => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  emailing: boolean;
  onEmail: () => void;
  onOpen: (channel: "whatsapp" | "sms") => void;
  onStatus: (status: "sent" | "skipped" | "pending") => void;
}

function ReminderRow({
  rem,
  customer,
  loan,
  today,
  highlighted,
  editing,
  draftText,
  setDraftText,
  onEdit,
  onCancelEdit,
  onSaveEdit,
  emailing,
  onEmail,
  onOpen,
  onStatus,
}: RowProps) {
  const meta = REMINDER_TYPE_META[rem.type];
  const { en, bn } = splitBilingualMessage(rem.message_text);
  const settled = rem.status !== "pending";
  const openedToday =
    rem.status === "pending" && !!rem.opened_at && dateInIndia(rem.opened_at) === today;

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
            {rem.status === "sent" && (
              <Badge variant="emerald">Sent{rem.channel ? ` · ${rem.channel}` : ""}</Badge>
            )}
            {rem.status === "skipped" && <Badge variant="slate">Skipped</Badge>}
            {openedToday && (
              <Badge variant="sky">
                Opened today{rem.opened_channel ? ` · ${rem.opened_channel}` : ""}
              </Badge>
            )}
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
          <div className="space-y-3">
            <Textarea
              rows={9}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="text-base leading-relaxed sm:text-sm"
            />
            <div className="flex items-center justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={onCancelEdit}>
                Cancel
              </Button>
              <Button size="sm" onClick={onSaveEdit}>
                Save text
              </Button>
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
  } = useRideCare();

  const [tabChoice, setTabChoice] = useState<MessageTab | null>(null);
  const [group, setGroup] = useState<GroupFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [combinedOpen, setCombinedOpen] = useState<Set<string>>(new Set());
  const [dayLimit, setDayLimit] = useState(DAYS_PER_PAGE);

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );
  const loanById = useMemo(() => new Map(db.loans.map((l) => [l.id, l])), [db.loans]);
  const scootyByCustomer = useMemo(
    () => new Map<string, Scooty>(db.scooties.map((s) => [s.customer_id, s])),
    [db.scooties]
  );

  const isOpenedToday = (r: Reminder) =>
    r.status === "pending" && !!r.opened_at && dateInIndia(r.opened_at) === today;

  const highlighted = highlightId ? db.reminders.find((r) => r.id === highlightId) : undefined;
  const autoTab: MessageTab = highlighted
    ? highlighted.status !== "pending"
      ? "sent"
      : highlighted.due_date > today
      ? "upcoming"
      : isOpenedToday(highlighted)
      ? "opened"
      : "send"
    : "send";
  const tab = tabChoice ?? autoTab;

  const buckets = useMemo(() => {
    const send: Reminder[] = [];
    const opened: Reminder[] = [];
    const upcoming: Reminder[] = [];
    const done: Reminder[] = [];
    for (const r of db.reminders) {
      if (group !== "all" && REMINDER_TYPE_META[r.type].group !== group) continue;
      const openedToday =
        r.status === "pending" && !!r.opened_at && dateInIndia(r.opened_at) === today;
      if (r.status !== "pending") done.push(r);
      else if (r.due_date > today) upcoming.push(r);
      else if (openedToday) opened.push(r);
      else send.push(r);
    }
    return { send, opened, upcoming, done };
  }, [db.reminders, group, today]);

  const totals = useMemo(() => {
    let send = 0;
    let opened = 0;
    let upcoming = 0;
    let sent = 0;
    for (const r of db.reminders) {
      const openedToday =
        r.status === "pending" && !!r.opened_at && dateInIndia(r.opened_at) === today;
      if (r.status !== "pending") sent += 1;
      else if (r.due_date > today) upcoming += 1;
      else if (openedToday) opened += 1;
      else send += 1;
    }
    return { send, opened, upcoming, sent, all: db.reminders.length };
  }, [db.reminders, today]);

  const visible = useMemo(() => {
    let list: Reminder[];
    if (tab === "send") list = buckets.send;
    else if (tab === "opened") list = buckets.opened;
    else if (tab === "upcoming") list = buckets.upcoming;
    else if (tab === "sent") list = buckets.done;
    else list = [...buckets.send, ...buckets.opened, ...buckets.upcoming, ...buckets.done];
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
      <div className="space-y-6">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-11 w-full max-w-md" />
        <Skeleton className="h-60 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  const tabs: Array<{ key: MessageTab; label: string; count: number }> = [
    { key: "send", label: "To send", count: totals.send },
    { key: "opened", label: "Opened", count: totals.opened },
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

  return (
    <div className="space-y-6 sm:space-y-7">
      <PageHeader
        title="Messages"
        subtitle="Every reminder on its own date, grouped by customer, in English and বাংলা. Tapping WhatsApp or SMS marks it opened today."
      />

      <div className="space-y-3.5">
        <div className="scroll-hide -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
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
                : tab === "opened"
                ? "Nothing opened today"
                : "Nothing here"
            }
            description={
              tab === "send"
                ? "Messages appear on the day they are due. Check Upcoming to see what is scheduled."
                : tab === "opened"
                ? "Reminders you open in WhatsApp or SMS today wait here until you mark them sent."
                : "Try another tab or filter."
            }
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {days.slice(0, highlightId ? days.length : dayLimit).map(({ date, clusters }) => {
            const heading = dayHeading(date, today);
            const count = clusters.reduce((n, c) => n + c.items.length, 0);
            return (
              <section key={date} className="space-y-3.5">
                <div className="flex items-center gap-3">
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
                      <Card key={clusterKey} className="rise-in overflow-hidden">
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
                                  {scooty.reg_no ? ` · ${scooty.reg_no}` : ""}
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
                            <div className="text-[11px] font-bold uppercase tracking-wider text-brand">
                              One combined message ({pending.length} reminders)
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
                              REMINDER_TYPE_META[rem.type].group === "emi" && rem.ref_id
                                ? loanById.get(rem.ref_id)
                                : undefined;
                            return (
                              <ReminderRow
                                key={rem.id}
                                rem={rem}
                                customer={customer}
                                loan={loan}
                                today={today}
                                highlighted={highlightId === rem.id}
                                editing={editingId === rem.id}
                                draftText={draftText}
                                setDraftText={setDraftText}
                                onEdit={() => {
                                  setEditingId(rem.id);
                                  setDraftText(rem.message_text);
                                }}
                                onCancelEdit={() => setEditingId(null)}
                                onSaveEdit={async () => {
                                  await updateReminderText(rem.id, draftText);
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
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-60 w-full" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
