"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, BellRing, Mail, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRideCare } from "@/components/ridecare-provider";
import {
  currentSubscription,
  disablePush,
  enablePush,
  fetchPushStatus,
  pushAvailability,
  sendTestPush,
  type PushAvailability,
} from "@/lib/push-client";
import { cn } from "@/lib/utils";

type ServerState = "checking" | "configured" | "missing" | "error";

function Switch({
  checked,
  onChange,
  disabled,
  label,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  id: string;
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2",
        checked ? "bg-brand" : "bg-line-strong"
      )}
    >
      <span
        className={cn(
          "inline-block h-5 w-5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  );
}

export function DailyCheckinSettings() {
  const { db, notify, updateSettings } = useRideCare();
  const [availability, setAvailability] = useState<PushAvailability | "checking">("checking");
  const [server, setServer] = useState<ServerState>("checking");
  const [serverDevices, setServerDevices] = useState<number | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const next = pushAvailability();
    setAvailability(next);
    try {
      const status = await fetchPushStatus();
      setServer(status.configured ? "configured" : "missing");
      setServerDevices(status.devices);
    } catch {
      setServer("error");
      setServerDevices(null);
    }
    if (next === "ready") {
      const sub = await currentSubscription().catch(() => null);
      setEnabled(Boolean(sub) && Notification.permission === "granted");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) {
        await enablePush();
        setEnabled(true);
        setServerDevices((d) => Math.max(1, d ?? 1));
        notify({ title: "Daily check-in is on", description: "You will get a morning notification when reminders are due.", variant: "success" });
      } else {
        await disablePush();
        setEnabled(false);
        setServerDevices((d) => (d && d > 0 ? d - 1 : 0));
        notify({ title: "Daily check-in is off" });
      }
    } catch (err) {
      notify({
        title: "Could not change notifications",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setAvailability(pushAvailability());
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      const { sent } = await sendTestPush();
      notify(
        sent > 0
          ? { title: "Test notification sent", description: "It should arrive within a few seconds.", variant: "success" }
          : { title: "No device received it", description: "Turn the toggle off and on again on this phone.", variant: "error" }
      );
    } catch (err) {
      notify({
        title: "Test failed",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const blocked =
    availability === "checking" ||
    availability === "unsupported" ||
    availability === "needs-install" ||
    server !== "configured";

  return (
    <div className="space-y-5" data-daily-checkin>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor="daily-checkin-switch" className="text-[15px] font-bold text-ink">
            Daily check-in notification
          </label>
          <p className="mt-0.5 text-[13px] text-muted">
            Every morning at about 8:30 AM, a notification such as
            {" "}<span className="font-semibold text-ink-2">&ldquo;🛵 RideCare: 5 reminders due today, 2 overdue&rdquo;</span>.
            Tapping it opens Messages. Nothing is sent on days with nothing due.
          </p>
        </div>
        <Switch
          id="daily-checkin-switch"
          label="Daily check-in notification"
          checked={enabled}
          onChange={toggle}
          disabled={busy || blocked}
        />
      </div>

      {availability === "needs-install" && (
        <div className="flex gap-2.5 rounded-xl bg-accent-soft p-3.5 text-[13px] text-accent-ink" data-push-note="ios">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            On iPhone, notifications work only after RideCare is added to the Home Screen (iOS 16.4 or newer):
            tap Share, then <strong>Add to Home Screen</strong>, then open RideCare from that icon and turn this on.
          </p>
        </div>
      )}
      {availability === "denied" && (
        <div className="flex gap-2.5 rounded-xl bg-rose-50 p-3.5 text-[13px] text-rose-700" data-push-note="denied">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Notifications are blocked for RideCare. Allow them in your phone or browser site settings, then
            come back and turn this on.
          </p>
        </div>
      )}
      {availability === "unsupported" && (
        <div className="flex gap-2.5 rounded-xl bg-surface-2 p-3.5 text-[13px] text-muted" data-push-note="unsupported">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>This browser cannot show push notifications. Use Chrome or Safari on your phone, with the app installed.</p>
        </div>
      )}
      {server === "missing" && (
        <div className="flex gap-2.5 rounded-xl bg-surface-2 p-3.5 text-[13px] text-muted" data-push-note="server">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Notifications are not switched on for the server yet (the push keys are not configured).</p>
        </div>
      )}
      {availability === "ready" && !enabled && server === "configured" && (
        <p className="flex items-center gap-2 text-[12.5px] text-muted">
          <Bell className="h-4 w-4" />
          Your phone will ask for permission when you turn this on.
        </p>
      )}
      {enabled && server === "configured" && serverDevices === 0 && (
        <div className="flex gap-2.5 rounded-xl bg-accent-soft p-3.5 text-[13px] text-accent-ink" data-push-note="resync">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            This browser has notification permission, but no device is registered on the server yet. Turn the switch off and back on to register this device.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={test} disabled={busy || !enabled}>
          <BellRing className="h-4 w-4" />
          Test notification
        </Button>
      </div>

      <div className="flex items-start justify-between gap-4 border-t border-line pt-5">
        <div className="min-w-0">
          <label htmlFor="daily-email-fallback" className="flex items-center gap-2 text-[14px] font-bold text-ink">
            <Mail className="h-4 w-4 text-muted" />
            Email me the summary if notifications can&rsquo;t reach my phone
          </label>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Optional. Sent to your reply-to email (or the showroom Gmail) only when no device got the push.
          </p>
        </div>
        <Switch
          id="daily-email-fallback"
          label="Email the daily summary when push is unavailable"
          checked={Boolean(db.settings.daily_email_fallback)}
          onChange={(next) => void updateSettings({ daily_email_fallback: next })}
        />
      </div>
    </div>
  );
}
