"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Edit3,
  Mail,
  MessageCircle,
  MessageSquare,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { REMINDER_TYPE_META, splitBilingualMessage } from "@/lib/templates";
import {
  buildSmsUrl,
  buildWhatsAppUrl,
  daysBetween,
  formatDisplayDate,
  formatShortDate,
} from "@/lib/utils";
import type { ReminderStatus } from "@/types/ridecare";

type MessageTab = "pending" | "sent" | "skipped" | "all";

function MessagesContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");

  const {
    db,
    loading,
    syncing,
    today,
    updateReminderText,
    markReminderStatus,
    sendReminderEmail,
    runDailyCron,
  } = useRideCare();

  const [tab, setTab] = useState<MessageTab>("pending");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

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

  const counts = useMemo(() => {
    const dueUpToToday = db.reminders.filter((r) => r.due_date <= today);
    return {
      pending: dueUpToToday.filter((r) => r.status === "pending").length,
      sent: db.reminders.filter((r) => r.status === "sent").length,
      skipped: db.reminders.filter((r) => r.status === "skipped").length,
      all: dueUpToToday.length,
    };
  }, [db.reminders, today]);

  const visibleReminders = useMemo(() => {
    let list = db.reminders;
    if (tab === "pending") {
      list = list.filter((r) => r.status === "pending" && r.due_date <= today);
    } else if (tab === "sent") {
      list = list.filter((r) => r.status === "sent");
    } else if (tab === "skipped") {
      list = list.filter((r) => r.status === "skipped");
    } else {
      list = list.filter((r) => r.due_date <= today || r.status !== "pending");
    }

    return [...list].sort((a, b) => {
      if (highlightId && a.id === highlightId) return -1;
      if (highlightId && b.id === highlightId) return 1;
      if (tab === "pending") return a.due_date.localeCompare(b.due_date);
      return b.due_date.localeCompare(a.due_date);
    });
  }, [db.reminders, highlightId, tab, today]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-52 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Messages
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Prefilled English + বাংলা reminders for WhatsApp, SMS, and Gmail SMTP
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => runDailyCron()}
          disabled={syncing}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          Run Cron &amp; Auto-Email
        </Button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { key: "pending", label: "Pending", count: counts.pending },
            { key: "sent", label: "Sent", count: counts.sent },
            { key: "skipped", label: "Skipped", count: counts.skipped },
            { key: "all", label: "All Due", count: counts.all },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-1.5 shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
              tab === item.key
                ? "bg-teal-700 border-teal-700 text-white"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <span>{item.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                tab === item.key
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {/* Messages List */}
      {visibleReminders.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <MessageSquareText className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              No {tab === "all" ? "" : tab} messages right now
            </p>
            <p className="text-xs text-slate-500">
              Daily reminders appear here automatically or when you run the daily check.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3.5">
          {visibleReminders.map((rem) => {
            const customer = customerMap.get(rem.customer_id);
            const scooty = customer ? scootyByCustomer.get(customer.id) : undefined;
            const meta = REMINDER_TYPE_META[rem.type];
            const { en, bn } = splitBilingualMessage(rem.message_text);
            const isEditing = editingId === rem.id;
            const daysOverdue = daysBetween(rem.due_date, today);
            const isHighlighted = highlightId === rem.id;

            return (
              <Card
                key={rem.id}
                className={
                  isHighlighted ? "border-teal-500 ring-2 ring-teal-500/20" : undefined
                }
              >
                <CardContent className="p-4 sm:p-5 space-y-3.5">
                  {/* Top Row: Customer + Type + Date */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/customers/${rem.customer_id}`}
                          className="text-sm sm:text-base font-bold text-slate-900 hover:text-teal-700"
                        >
                          {customer?.name || "Customer"}
                        </Link>
                        <Badge variant={meta?.tone || "default"}>
                          {meta?.label || rem.type}
                        </Badge>
                        {rem.status === "sent" && (
                          <Badge variant="emerald">
                            Sent{rem.channel ? ` · ${rem.channel}` : ""}
                          </Badge>
                        )}
                        {rem.status === "skipped" && (
                          <Badge variant="slate">Skipped</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-1">
                        <span>{customer?.phone || "No phone"}</span>
                        <span>·</span>
                        <span>{customer?.email || "No email (WhatsApp/SMS only)"}</span>
                        {scooty && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-slate-600">
                              {scooty.model} ({scooty.reg_no || "No Reg"})
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant={
                          rem.status === "pending" && daysOverdue > 0
                            ? "rose"
                            : rem.due_date === today
                            ? "teal"
                            : "outline"
                        }
                        className="tabular-nums"
                      >
                        {rem.due_date === today
                          ? "Due Today"
                          : daysOverdue > 0
                          ? `${daysOverdue}d overdue (${formatShortDate(rem.due_date)})`
                          : formatDisplayDate(rem.due_date)}
                      </Badge>
                      {!isEditing && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={() => {
                            setEditingId(rem.id);
                            setDraftText(rem.message_text);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Message Body (English + Bengali) or Editor */}
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <Textarea
                        rows={6}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        className="text-sm leading-relaxed"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          onClick={async () => {
                            await updateReminderText(rem.id, draftText);
                            setEditingId(null);
                          }}
                        >
                          Save Text
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5 text-sm leading-relaxed text-slate-800">
                      <div>
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                          English
                        </span>
                        <p className="whitespace-pre-line">{en}</p>
                      </div>
                      {bn && (
                        <div className="pt-2 border-t border-slate-200/80">
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                            বাংলা (Bengali)
                          </span>
                          <p className="whitespace-pre-line">{bn}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold shadow-2xs transition-colors"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>

                          <a
                            href={buildSmsUrl(customer.phone, rem.message_text)}
                            onClick={() => {
                              if (rem.status === "pending") {
                                markReminderStatus(rem.id, "sent", "sms");
                              }
                            }}
                            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-xs font-semibold shadow-2xs transition-colors"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-slate-600" />
                            SMS
                          </a>
                        </>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 text-xs"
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
                        <Mail className="h-3.5 w-3.5 text-indigo-600" />
                        {sendingEmailId === rem.id
                          ? "Sending..."
                          : customer?.email
                          ? "Email"
                          : "No Email"}
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      {rem.status === "pending" ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-9 text-xs"
                            onClick={() => markReminderStatus(rem.id, "sent", null)}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Mark Sent
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-9 text-xs text-slate-500"
                            onClick={() => markReminderStatus(rem.id, "skipped", null)}
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                            Skip
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-9 text-xs text-slate-600"
                          onClick={() =>
                            markReminderStatus(rem.id, "pending" as ReminderStatus, null)
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reopen
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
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
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-52 w-full" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
