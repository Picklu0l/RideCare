"use client";

import React, { useState } from "react";
import { AlertTriangle, Bell, CheckCircle2, Download, FileJson, FileSpreadsheet, Globe, RefreshCw, Save, Smartphone } from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page";
import { DailyCheckinSettings } from "@/components/daily-checkin-settings";
import { APP_VERSION } from "@/lib/version";
import { getReminderMeta, renderBilingualMessage, splitBilingualMessage } from "@/lib/templates";
import {
  buildCustomersCsv,
  buildFullJsonBackup,
  buildLoansCsv,
  buildRemindersCsv,
  triggerDownload,
} from "@/lib/export";
import { estimateSms, isPlaceholderEmail, isPlaceholderLink } from "@/lib/utils";
import type { AppSettings, ReminderType } from "@/types/ridecare";

type SettingsPatch = Partial<
  Pick<
    AppSettings,
    | "owner_name"
    | "business_name"
    | "sender_email"
    | "google_review_link"
    | "booking_link"
    | "daily_email_fallback"
  >
>;

const PREVIEW_CTX = {
  customer_name: "Anita Roy",
  model: "Honda Activa 6G",
  service_number: 1,
  km_target: 500,
  due_date: "2026-07-10",
  grace_end_date: "2026-07-20",
  emi_date: "2026-07-05",
  company: "Bajaj Finance",
  emi_amount: 3250,
  emi_no: 2,
  tenure: 12,
  next_service_number: 2,
  next_km_target: 1000,
  next_due_date: "2026-08-10",
};

function TemplatePreview({
  type,
  textEn,
  textBn,
  settings,
}: {
  type: ReminderType;
  textEn: string;
  textBn: string;
  settings: AppSettings;
}) {
  const rendered = renderBilingualMessage(
    [{ type, label: type, text_en: textEn, text_bn: textBn, updated_at: "" }],
    type,
    { ...PREVIEW_CTX, settings }
  );
  const { en, bn } = splitBilingualMessage(rendered);
  const sms = estimateSms(rendered);
  return (
    <div
      className="rounded-2xl border border-dashed border-line-strong bg-surface p-4"
      data-template-preview={type}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
          Preview with sample data
        </span>
        <span className="text-[11px] text-muted">
          SMS: {sms.encoding}, {sms.units} characters, about {sms.parts} {sms.parts === 1 ? "part" : "parts"}
        </span>
      </div>
      <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-2">{en}</p>
      {bn && <p className="bn-text mt-3 whitespace-pre-line border-t border-line pt-3 text-[13px] text-ink-2">{bn}</p>}
    </div>
  );
}

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3.5 border-b border-line px-5 py-5 sm:px-6">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </Card>
  );
}

function ShowroomSettingsForm({
  settings,
  onSave,
}: {
  settings: AppSettings;
  onSave: (patch: SettingsPatch) => Promise<void>;
}) {
  const [businessName, setBusinessName] = useState(settings.business_name);
  const [ownerName, setOwnerName] = useState(settings.owner_name);
  const [senderEmail, setSenderEmail] = useState(settings.sender_email);
  const [googleReviewLink, setGoogleReviewLink] = useState(settings.google_review_link);
  const [bookingLink, setBookingLink] = useState(settings.booking_link);
  const [saving, setSaving] = useState(false);

  const reviewWarning =
    !googleReviewLink.trim() || isPlaceholderLink(googleReviewLink);
  const bookingWarning = isPlaceholderLink(bookingLink);
  const emailWarning = Boolean(senderEmail.trim()) && isPlaceholderEmail(senderEmail);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        business_name: businessName,
        owner_name: ownerName,
        sender_email: senderEmail,
        google_review_link: googleReviewLink,
        booking_link: bookingLink,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="set-biz">Showroom name</Label>
          <Input id="set-biz" value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="set-owner">Owner name (used in the dashboard greeting)</Label>
          <Input id="set-owner" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="set-email">Reply-to email</Label>
          <Input
            id="set-email"
            type="email"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            placeholder="showroom@example.com"
          />
          <p className="mt-1 text-[11.5px] text-muted">
            Emails send from the server&rsquo;s Gmail SMTP account with this address as Reply-To.
          </p>
          {emailWarning && (
            <p className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-accent-ink">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Placeholder email detected — clear it or enter your real email so daily fallback alerts reach you.
            </p>
          )}
        </div>
        <div>
          <Label htmlFor="set-review">Google review link</Label>
          <Input
            id="set-review"
            type="url"
            value={googleReviewLink}
            onChange={(e) => setGoogleReviewLink(e.target.value)}
            placeholder="https://g.page/r/..."
          />
          {reviewWarning && (
            <p className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-accent-ink">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {isPlaceholderLink(googleReviewLink)
                ? "Replace this placeholder URL with your real Google review link."
                : "Leave blank to omit the link, or paste your Google Business review link."}
            </p>
          )}
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="set-booking">Service booking link (optional)</Label>
          <Input
            id="set-booking"
            type="url"
            value={bookingLink}
            onChange={(e) => setBookingLink(e.target.value)}
            placeholder="https://..."
          />
          {bookingWarning && (
            <p className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-accent-ink">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Placeholder link detected — clear it or enter your real booking URL.
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const {
    db,
    loading,
    today,
    notify,
    updateSettings,
    updateTemplate,
    refreshPendingMessages,
    loadAllActivity,
  } = useRideCare();

  const [editingTemplate, setEditingTemplate] = useState<ReminderType | null>(null);
  const [tplEn, setTplEn] = useState("");
  const [tplBn, setTplBn] = useState("");
  const [exportingJson, setExportingJson] = useState(false);
  const [refreshingMessages, setRefreshingMessages] = useState(false);

  if (loading) {
    return (
      <div className="space-y-6 sm:space-y-7">
        <PageHeader
          title="Settings"
          subtitle="Showroom details, data export, links used inside messages, and the English + বাংলা templates."
        />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-7">
      <PageHeader
        title="Settings"
        subtitle="Showroom details, data export, links used inside messages, and the English + বাংলা templates."
      />

      <Section
        icon={<Globe className="h-5 w-5" />}
        title="Showroom & links"
        description="Inserted automatically into every WhatsApp, SMS and email message."
      >
        <ShowroomSettingsForm
          key={db.settings.updated_at || "default"}
          settings={db.settings}
          onSave={updateSettings}
        />
      </Section>

      <Section
        icon={<Bell className="h-5 w-5" />}
        title="Daily check-in"
        description="A morning nudge on your phone so nothing due gets missed."
      >
        <DailyCheckinSettings />
      </Section>

      <Section
        icon={<Download className="h-5 w-5" />}
        title="Data export & backup"
        description="Download spreadsheets for Excel / Google Sheets or a full JSON backup anytime."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 rounded-2xl p-4 text-left"
            onClick={() => {
              triggerDownload(
                `ridecare-customers-${today}.csv`,
                buildCustomersCsv(db),
                "text/csv;charset=utf-8"
              );
              notify({ title: "Customers CSV downloaded", variant: "success" });
            }}
          >
            <span className="flex items-center gap-2 font-bold text-ink">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Customers CSV
            </span>
            <span className="text-xs font-normal text-muted">
              {db.customers.length} customers, scooties & services
            </span>
          </Button>

          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 rounded-2xl p-4 text-left"
            onClick={() => {
              triggerDownload(
                `ridecare-loans-${today}.csv`,
                buildLoansCsv(db),
                "text/csv;charset=utf-8"
              );
              notify({ title: "Loans CSV downloaded", variant: "success" });
            }}
          >
            <span className="flex items-center gap-2 font-bold text-ink">
              <FileSpreadsheet className="h-4 w-4 text-brand" />
              Loans CSV
            </span>
            <span className="text-xs font-normal text-muted">
              {db.loans.length} loan accounts & EMI schedules
            </span>
          </Button>

          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 rounded-2xl p-4 text-left"
            onClick={() => {
              triggerDownload(
                `ridecare-reminders-${today}.csv`,
                buildRemindersCsv(db),
                "text/csv;charset=utf-8"
              );
              notify({ title: "Reminders CSV downloaded", variant: "success" });
            }}
          >
            <span className="flex items-center gap-2 font-bold text-ink">
              <FileSpreadsheet className="h-4 w-4 text-accent-ink" />
              Reminders CSV
            </span>
            <span className="text-xs font-normal text-muted">
              {db.reminders.length} scheduled & sent messages
            </span>
          </Button>

          <Button
            variant="outline"
            disabled={exportingJson}
            className="h-auto flex-col items-start gap-1 rounded-2xl p-4 text-left"
            onClick={async () => {
              setExportingJson(true);
              try {
                const activity = await loadAllActivity();
                triggerDownload(
                  `ridecare-backup-${today}.json`,
                  buildFullJsonBackup({ ...db, activity }, today),
                  "application/json;charset=utf-8"
                );
                notify({ title: "Full JSON backup downloaded", variant: "success" });
              } catch (err) {
                notify({
                  title: "Backup failed",
                  description: err instanceof Error ? err.message : "Could not export backup.",
                  variant: "error",
                });
              } finally {
                setExportingJson(false);
              }
            }}
          >
            <span className="flex items-center gap-2 font-bold text-ink">
              <FileJson className="h-4 w-4 text-violet-600" />
              {exportingJson ? "Preparing backup…" : "Full JSON backup"}
            </span>
            <span className="text-xs font-normal text-muted">
              All tables, activity log & templates
            </span>
          </Button>
        </div>
      </Section>

      <Section
        icon={<Smartphone className="h-5 w-5" />}
        title="Install on your phone"
        description="Opens full screen like an app, with its own icon."
      >
        <ol className="grid grid-cols-1 gap-4 text-[13.5px] leading-relaxed text-ink-2 sm:grid-cols-2">
          <li className="rounded-2xl bg-surface-2 p-4 ring-1 ring-inset ring-line">
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">
              Android (Chrome)
            </div>
            Tap the ⋮ menu, then <b>Install app</b> or <b>Add to Home screen</b>.
          </li>
          <li className="rounded-2xl bg-surface-2 p-4 ring-1 ring-inset ring-line">
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">
              iPhone (Safari)
            </div>
            Tap the Share button, then <b>Add to Home Screen</b>. It must be Safari, not Chrome.
          </li>
        </ol>
      </Section>

      <Section
        icon={<CheckCircle2 className="h-5 w-5" />}
        title="Message templates"
        description="Each message is written in English first and বাংলা second."
      >
        <div className="mb-5 flex flex-col gap-3 rounded-xl bg-surface-2 px-4 py-3 text-[12px] leading-relaxed text-muted ring-1 ring-inset ring-line sm:flex-row sm:items-center sm:justify-between">
          <div>
            Placeholders:{" "}
            <code className="font-mono text-[11.5px] text-ink-2">
              {"{customer_name} {model} {service_number} {km_target} {due_date} {grace_end_date} {emi_date} {company} {emi_amount} {emi_no} {tenure} {service_ordinal} {service_ordinal_bn} {next_service_number} {next_km_target} {next_due_date} {booking_link} {google_review_link} {business_name}"}
            </code>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={refreshingMessages}
            onClick={async () => {
              setRefreshingMessages(true);
              try {
                await refreshPendingMessages();
              } finally {
                setRefreshingMessages(false);
              }
            }}
          >
            <RefreshCw className={`h-4 w-4 ${refreshingMessages ? "animate-spin" : ""}`} />
            {refreshingMessages ? "Refreshing…" : "Refresh pending messages"}
          </Button>
        </div>
        <div className="divide-y divide-line">
          {db.templates.map((tpl) => {
            const isEditing = editingTemplate === tpl.type;
            const meta = getReminderMeta(tpl.type);
            return (
              <div key={tpl.type} className="space-y-3 py-5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <Badge variant={meta.tone}>{meta.label}</Badge>
                    <span className="truncate font-mono text-[11px] text-faint">{tpl.type}</span>
                  </div>
                  {!isEditing && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingTemplate(tpl.type);
                        setTplEn(tpl.text_en);
                        setTplBn(tpl.text_bn);
                      }}
                    >
                      Edit
                    </Button>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-4 rounded-2xl bg-surface-2 p-4 ring-1 ring-inset ring-line">
                    <div>
                      <Label>English</Label>
                      <Textarea rows={4} value={tplEn} onChange={(e) => setTplEn(e.target.value)} />
                    </div>
                    <div>
                      <Label>বাংলা</Label>
                      <Textarea rows={4} value={tplBn} onChange={(e) => setTplBn(e.target.value)} />
                    </div>
                    <TemplatePreview
                      type={tpl.type as ReminderType}
                      textEn={tplEn}
                      textBn={tplBn}
                      settings={db.settings}
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setEditingTemplate(null)}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={async () => {
                          await updateTemplate(tpl.type, tplEn, tplBn);
                          setEditingTemplate(null);
                        }}
                      >
                        Save template
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-surface-2 ring-1 ring-inset ring-line md:grid-cols-2">
                    <div className="p-4">
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                        English
                      </div>
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-2">
                        {tpl.text_en}
                      </p>
                    </div>
                    <div className="border-t border-line p-4 md:border-l md:border-t-0">
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-faint">
                        বাংলা
                      </div>
                      <p className="bn-text whitespace-pre-line text-[13px] text-ink-2">{tpl.text_bn}</p>
                    </div>
                  </div>
                )}
                {!isEditing && (
                  <TemplatePreview
                    type={tpl.type as ReminderType}
                    textEn={tpl.text_en}
                    textBn={tpl.text_bn}
                    settings={db.settings}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <p className="pb-2 text-center text-xs font-semibold text-faint" data-app-version>
        RideCare v{APP_VERSION}
      </p>
    </div>
  );
}
