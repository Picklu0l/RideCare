"use client";

import React, { useState } from "react";
import { CheckCircle2, Database, Globe, RefreshCw, RotateCcw, Save, Smartphone } from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page";
import { REMINDER_TYPE_META } from "@/lib/templates";
import type { AppSettings, ReminderType } from "@/types/ridecare";

type SettingsPatch = Partial<
  Pick<
    AppSettings,
    | "owner_name"
    | "business_name"
    | "owner_phone"
    | "sender_email"
    | "google_review_link"
    | "booking_link"
  >
>;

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
  const [ownerPhone, setOwnerPhone] = useState(settings.owner_phone);
  const [senderEmail, setSenderEmail] = useState(settings.sender_email);
  const [googleReviewLink, setGoogleReviewLink] = useState(settings.google_review_link);
  const [bookingLink, setBookingLink] = useState(settings.booking_link);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        business_name: businessName,
        owner_name: ownerName,
        owner_phone: ownerPhone,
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
          <Label htmlFor="set-phone">Owner phone</Label>
          <Input id="set-phone" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="set-email">Sender / reply-to email</Label>
          <Input
            id="set-email"
            type="email"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-review">Google review link</Label>
          <Input
            id="set-review"
            type="url"
            value={googleReviewLink}
            onChange={(e) => setGoogleReviewLink(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-booking">Service booking link</Label>
          <Input
            id="set-booking"
            type="url"
            value={bookingLink}
            onChange={(e) => setBookingLink(e.target.value)}
          />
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
  const { db, loading, syncing, mode, updateSettings, updateTemplate, runDailyCron, resetDemoData } =
    useRideCare();

  const [editingTemplate, setEditingTemplate] = useState<ReminderType | null>(null);
  const [tplEn, setTplEn] = useState("");
  const [tplBn, setTplBn] = useState("");

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-7">
      <PageHeader
        title="Settings"
        subtitle="Showroom details, links used inside messages, and the English + বাংলা templates."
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
        icon={<Database className="h-5 w-5" />}
        title="Automation & storage"
        description="The daily check runs by itself when the app opens and once a day on the server."
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">Backend</span>
              <Badge variant={mode === "supabase" ? "emerald" : "amber"}>
                {mode === "supabase" ? "Supabase Postgres + Realtime" : "Demo data on this machine"}
              </Badge>
            </div>
            <p className="max-w-xl text-[13px] leading-relaxed text-muted">
              {mode === "supabase"
                ? "Realtime sync across devices. The Vercel cron calls /api/cron/daily every morning."
                : "Running on local JSON through /api/local-db. Add Supabase keys in .env.local for cloud sync."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => runDailyCron()} disabled={syncing}>
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              Run daily check now
            </Button>
            {mode === "demo" && (
              <Button variant="ghost" size="sm" onClick={() => resetDemoData()}>
                <RotateCcw className="h-4 w-4" />
                Reset demo data
              </Button>
            )}
          </div>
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
        <p className="mb-5 rounded-xl bg-surface-2 px-4 py-3 text-[12px] leading-relaxed text-muted ring-1 ring-inset ring-line">
          Placeholders:{" "}
          <code className="font-mono text-[11.5px] text-ink-2">
            {"{customer_name} {model} {reg_no} {service_number} {km_target} {due_date} {grace_end_date} {emi_date} {company} {booking_link} {google_review_link} {business_name}"}
          </code>
        </p>
        <div className="divide-y divide-line">
          {db.templates.map((tpl) => {
            const isEditing = editingTemplate === tpl.type;
            const meta = REMINDER_TYPE_META[tpl.type];
            return (
              <div key={tpl.type} className="space-y-3 py-5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <Badge variant={meta?.tone ?? "slate"}>{meta?.label ?? tpl.label}</Badge>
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
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
