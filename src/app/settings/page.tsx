"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Database,
  Globe,
  RefreshCw,
  RotateCcw,
  Save,
} from "lucide-react";
import { useRideCare } from "@/components/ridecare-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { AppSettings, ReminderType } from "@/types/ridecare";

function ShowroomSettingsForm({
  settings,
  onSave,
}: {
  settings: AppSettings;
  onSave: (
    patch: Partial<
      Pick<
        AppSettings,
        | "owner_name"
        | "business_name"
        | "owner_phone"
        | "sender_email"
        | "google_review_link"
        | "booking_link"
      >
    >
  ) => Promise<void>;
}) {
  const [businessName, setBusinessName] = useState(settings.business_name);
  const [ownerName, setOwnerName] = useState(settings.owner_name);
  const [ownerPhone, setOwnerPhone] = useState(settings.owner_phone);
  const [senderEmail, setSenderEmail] = useState(settings.sender_email);
  const [googleReviewLink, setGoogleReviewLink] = useState(settings.google_review_link);
  const [bookingLink, setBookingLink] = useState(settings.booking_link);
  const [savingSettings, setSavingSettings] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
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
      setSavingSettings(false);
    }
  };

  return (
    <form onSubmit={handleSaveSettings} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <Label htmlFor="set-biz">Business / Showroom Name</Label>
          <Input
            id="set-biz"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-owner">Owner Name</Label>
          <Input
            id="set-owner"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-phone">Owner Phone</Label>
          <Input
            id="set-phone"
            value={ownerPhone}
            onChange={(e) => setOwnerPhone(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-email">Sender / Reply-To Email</Label>
          <Input
            id="set-email"
            type="email"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-review">Google Review Link</Label>
          <Input
            id="set-review"
            type="url"
            value={googleReviewLink}
            onChange={(e) => setGoogleReviewLink(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="set-booking">Existing Booking Website Link</Label>
          <Input
            id="set-booking"
            type="url"
            value={bookingLink}
            onChange={(e) => setBookingLink(e.target.value)}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={savingSettings}>
          <Save className="h-4 w-4" />
          {savingSettings ? "Saving..." : "Save Showroom Settings"}
        </Button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const {
    db,
    loading,
    syncing,
    mode,
    updateSettings,
    updateTemplate,
    runDailyCron,
    resetDemoData,
  } = useRideCare();

  const [editingTemplate, setEditingTemplate] = useState<ReminderType | null>(null);
  const [tplEn, setTplEn] = useState("");
  const [tplBn, setTplBn] = useState("");

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Settings &amp; Templates
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Showroom details, booking/review links, and bilingual EN + বাংলা templates
        </p>
      </div>

      {/* Business & Links */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-teal-700" />
            Showroom &amp; Links
          </CardTitle>
          <CardDescription>
            Automatically inserted into every generated WhatsApp, SMS, and Email reminder
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <ShowroomSettingsForm
            key={db.settings.updated_at || "default"}
            settings={db.settings}
            onSave={updateSettings}
          />
        </CardContent>
      </Card>

      {/* Sync & Daily Cron Operations */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4 text-teal-700" />
            Sync &amp; Daily Cron
          </CardTitle>
          <CardDescription>
            Storage backend status, manual cron trigger, and demo controls
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">Active Backend:</span>
              <Badge variant={mode === "supabase" ? "emerald" : "amber"}>
                {mode === "supabase" ? "Supabase Postgres + Realtime" : "Local Seed / Demo Mode"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              {mode === "supabase"
                ? "Realtime sync enabled across devices. Daily Vercel cron hits /api/cron/daily."
                : "Running with local JSON persistence (/api/local-db). Add Supabase keys in .env.local for cloud sync."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => runDailyCron()} disabled={syncing}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              Run Daily Check Now
            </Button>
            {mode === "demo" && (
              <Button variant="secondary" size="sm" onClick={() => resetDemoData()}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Bilingual Message Templates */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle>Message Templates (English + বাংলা)</CardTitle>
          <CardDescription>
            Available placeholders:{" "}
            <code className="text-[11px] bg-slate-100 px-1 py-0.5 rounded">
              {"{customer_name} {model} {reg_no} {service_number} {km_target} {due_date} {grace_end_date} {emi_date} {company} {booking_link} {google_review_link} {business_name}"}
            </code>
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 divide-y divide-slate-100">
          {db.templates.map((tpl) => {
            const isEditing = editingTemplate === tpl.type;
            return (
              <div key={tpl.type} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{tpl.label}</div>
                    <div className="text-[11px] font-mono text-slate-400">{tpl.type}</div>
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
                      Edit Template
                    </Button>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                    <div>
                      <Label>English Text</Label>
                      <Textarea
                        rows={3}
                        value={tplEn}
                        onChange={(e) => setTplEn(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Bengali Text (বাংলা)</Label>
                      <Textarea
                        rows={3}
                        value={tplBn}
                        onChange={(e) => setTplBn(e.target.value)}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingTemplate(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={async () => {
                          await updateTemplate(tpl.type, tplEn, tplBn);
                          setEditingTemplate(null);
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Save Template
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600">
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200/70">
                      <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                        English
                      </div>
                      <p className="leading-relaxed">{tpl.text_en}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200/70">
                      <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                        বাংলা
                      </div>
                      <p className="leading-relaxed">{tpl.text_bn}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
