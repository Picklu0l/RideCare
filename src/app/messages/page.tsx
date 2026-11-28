"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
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
  splitBilingualMessage,
  type ReminderGroup,
} from "@/lib/templates";
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  cn,
  daysBetween,
  parseISODate,
} from "@/lib/utils";
import type { Reminder } from "@/types/ridecare";
import { formatRupees, loanProgressLabel } from "@/lib/loan";

const DAYS_PER_PAGE = 7;

type MessageTab = "send" | "upcoming" | "sent" | "all";
type GroupFilter = "all" | ReminderGroup;

const GROUP_FILTERS: Array<{ key: GroupFilter; label: string }> = [
  { key: "all", label: "Everything" },
  { key: "delivery", label: "Delivery" },
  { key: "service", label: "Services" },
  { key: "emi", label: "EMI" },
  { key: "feedback", label: "Feedback & reviews" },
];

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

function MessagesContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");

  const {
    db,
    loading,
    today,
    updateReminderText,
    markReminderStatus,
    sendReminderEmail,
  } = useRideCare();

  const [tabChoice, setTabChoice] = useState<MessageTab | null>(null);
  const [group, setGroup] = useState<GroupFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [dayLimit, setDayLimit] = useState(DAYS_PER_PAGE);

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );
  const loanById = useMemo(() => new Map(db.loans.map((l) => [l.id, l])), [db.loans]);
  const scootyByCustomer = useMemo(
    () => new Map(db.scooties.map((s) => [s.customer_id, s])),
    [db.scooties]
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

  const inGroup = (r: Reminder) => group === "all" || REMINDER_TYPE_META[r.type].group === group;

  const buckets = useMemo(() => {
    const send: Reminder[] = [];
    const upcoming: Reminder[] = [];
    const done: Reminder[] = [];
    for (const r of db.reminders) {
      if (!inGroup(r)) continue;
      if (r.status !== "pending") done.push(r);
      else if (r.due_date <= today) send.push(r);
      else upcoming.push(r);
    }
    return { send, upcoming, done };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.reminders, group, today]);

  const totals = useMemo(() => {
    let send = 0;
    let upcoming = 0;
    let sent = 0;
    for (const r of db.reminders) {
      if (r.status !== "pending") sent += 1;
      else if (r.due_date <= today) send += 1;
      else upcoming += 1;
    }
    return { send, upcoming, sent, all: db.reminders.length };
  }, [db.reminders, today]);

  const visible = useMemo(() => {
    let list: Reminder[];
    if (tab === "send") list = buckets.send;
    else if (tab === "upcoming") list = buckets.upcoming;
    else if (tab === "sent") list = buckets.done;
    else list = [...buckets.send, ...buckets.upcoming, ...buckets.done];

    const asc = tab === "upcoming";
    return [...list].sort((a, b) => {
      const byDate = asc ? a.due_date.localeCompare(b.due_date) : b.due_date.localeCompare(a.due_date);
      if (byDate !== 0) return tab === "send" ? -byDate : byDate;
      return a.type.localeCompare(b.type);
    });
  }, [buckets, tab]);

  const groups = useMemo(() => {
    const map = new Map<string, Reminder[]>();
    for (const r of visible) {
      const key = r.due_date;
      const arr = map.get(key);
      if (arr) arr.push(r);
      else map.set(key, [r]);
    }
    return [...map.entries()];
  }, [visible]);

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
    { key: "upcoming", label: "Upcoming", count: totals.upcoming },
    { key: "sent", label: "Done", count: totals.sent },
    { key: "all", label: "All", count: totals.all },
  ];

  return (
    <div className="space-y-6 sm:space-y-7">
      <PageHeader
        title="Messages"
        subtitle="Every reminder on its own date, in English and বাংলা. The list updates itself each day."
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
                "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-bold transition-all",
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
                "shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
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

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MessageSquareText className="h-5 w-5" />}
            title={tab === "send" ? "You are all caught up" : "Nothing here"}
            description={
              tab === "send"
                ? "Messages appear on the day they are due. Check Upcoming to see what is scheduled."
                : "Try another tab or filter."
            }
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {groups.slice(0, highlightId ? groups.length : dayLimit).map(([date, items]) => {
            const heading = dayHeading(date, today);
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
                  <span className="text-xs font-semibold tabular-nums text-faint">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-3.5">
                  {items.map((rem) => {
                    const customer = customerMap.get(rem.customer_id);
                    const scooty = customer ? scootyByCustomer.get(customer.id) : undefined;
                    const meta = REMINDER_TYPE_META[rem.type];
                    const { en, bn } = splitBilingualMessage(rem.message_text);
                    const isEditing = editingId === rem.id;
                    const isHighlighted = highlightId === rem.id;
                    const settled = rem.status !== "pending";

                    return (
                      <Card
                        key={rem.id}
                        className={cn(
                          "rise-in overflow-hidden",
                          isHighlighted && "border-brand ring-4 ring-brand/10",
                          settled && "opacity-80"
                        )}
                      >
                        <div className="flex items-start gap-3.5 p-4 sm:p-5">
                          <Avatar name={customer?.name || "?"} className="hidden sm:flex" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                              <Link
                                href={`/customers/${rem.customer_id}`}
                                className="text-[15px] font-bold text-ink hover:text-brand"
                              >
                                {customer?.name || "Customer"}
                              </Link>
                              <Badge variant={meta.tone}>{meta.label}</Badge>
                              {rem.status === "sent" && (
                                <Badge variant="emerald">
                                  Sent{rem.channel ? ` · ${rem.channel}` : ""}
                                </Badge>
                              )}
                              {rem.status === "skipped" && <Badge variant="slate">Skipped</Badge>}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                              {scooty && (
                                <span className="font-semibold text-ink-2">
                                  {scooty.model}
                                  {scooty.reg_no ? ` · ${scooty.reg_no}` : ""}
                                </span>
                              )}
                              <span>{customer?.phone || "No phone"}</span>
                              <span>{customer?.email || "No email"}</span>
                            </div>
                            {(() => {
                              const loan =
                                meta.group === "emi" && rem.ref_id ? loanById.get(rem.ref_id) : undefined;
                              if (!loan) return null;
                              return (
                                <div className="mt-1.5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink">
                                  <span>{loan.company}</span>
                                  <span className="tabular-nums">{formatRupees(loan.emi_amount)}</span>
                                  <span className="tabular-nums">{loanProgressLabel(loan)}</span>
                                </div>
                              );
                            })()}
                          </div>
                          {!isEditing && (
                            <button
                              type="button"
                              title="Edit message"
                              aria-label="Edit message"
                              onClick={() => {
                                setEditingId(rem.id);
                                setDraftText(rem.message_text);
                              }}
                              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-ink/5 hover:text-ink"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                          {isEditing ? (
                            <div className="space-y-3">
                              <Textarea
                                rows={9}
                                value={draftText}
                                onChange={(e) => setDraftText(e.target.value)}
                                className="text-sm leading-relaxed"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={async () => {
                                    await updateReminderText(rem.id, draftText);
                                    setEditingId(null);
                                  }}
                                >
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
                                <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink">
                                  {en}
                                </p>
                              </div>
                              {bn && (
                                <div className="border-t border-line p-4 lg:border-l lg:border-t-0">
                                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                                    বাংলা
                                  </div>
                                  <p className="bn-text whitespace-pre-line text-[13.5px] text-ink">
                                    {bn}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              {customer?.phone && (
                                <>
                                  <a
                                    href={buildWhatsAppUrl(customer.phone, rem.message_text)}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={() => {
                                      if (rem.status === "pending") {
                                        markReminderStatus(rem.id, "sent", "whatsapp");
                                      }
                                    }}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-[13px] font-semibold text-white shadow-soft transition-colors hover:bg-emerald-700"
                                  >
                                    <MessageCircle className="h-4 w-4" />
                                    WhatsApp
                                  </a>
                                  <a
                                    href={buildSmsUrl(customer.phone, rem.message_text)}
                                    onClick={() => {
                                      if (rem.status === "pending") {
                                        markReminderStatus(rem.id, "sent", "sms");
                                      }
                                    }}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 text-[13px] font-semibold text-ink transition-colors hover:bg-surface-2"
                                  >
                                    <MessageSquare className="h-4 w-4 text-muted" />
                                    SMS
                                  </a>
                                </>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={!customer?.email || sendingEmailId === rem.id}
                                title={
                                  customer?.email
                                    ? `Send email to ${customer.email}`
                                    : "Customer has no email address"
                                }
                                onClick={async () => {
                                  setSendingEmailId(rem.id);
                                  try {
                                    await sendReminderEmail(rem.id);
                                  } finally {
                                    setSendingEmailId(null);
                                  }
                                }}
                              >
                                <Mail className="h-4 w-4 text-brand" />
                                {sendingEmailId === rem.id ? "Sending…" : "Email"}
                              </Button>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {rem.status === "pending" ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => markReminderStatus(rem.id, "sent", null)}
                                  >
                                    <Check className="h-4 w-4" />
                                    Mark sent
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => markReminderStatus(rem.id, "skipped", null)}
                                  >
                                    <SkipForward className="h-4 w-4" />
                                    Skip
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => markReminderStatus(rem.id, "pending", null)}
                                >
                                  <RotateCcw className="h-4 w-4" />
                                  Reopen
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {groups.length > dayLimit && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setDayLimit((n) => n + DAYS_PER_PAGE)}>
                Show {Math.min(DAYS_PER_PAGE, groups.length - dayLimit)} more days
                <span className="text-muted">({groups.length - dayLimit} left)</span>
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
