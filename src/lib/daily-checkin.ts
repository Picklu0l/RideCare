import type { Reminder } from "@/types/ridecare";
import { buildDailySummary } from "@/lib/daily-summary";
import { isPushConfigured, sendPushToAll, type PushResult, type PushSender } from "@/lib/push";
import type { PushStore } from "@/lib/push-store";

export interface CheckinResult {
  skipped?: "nothing_due";
  push: PushResult & { configured: boolean };
  emailFallback: "sent" | "not_needed" | "off" | "not_configured" | "failed";
  title: string;
}

export interface CheckinDeps {
  store: PushStore;
  reminders: Reminder[];
  today: string;
  origin: string;
  emailFallbackEnabled: boolean;
  sendEmail?: (summary: { subject: string; text: string }) => Promise<boolean>;
  pushSender?: PushSender;
  pushConfigured?: boolean;
}

/**
 * Morning check-in: one push to every registered device, or nothing at all when no reminder is
 * due. The summary email goes out only as a fallback when push could not reach any device.
 */
export async function runDailyCheckin(deps: CheckinDeps): Promise<CheckinResult> {
  const summary = buildDailySummary(deps.reminders, deps.today);
  const configured = deps.pushConfigured ?? isPushConfigured();
  const noPush = { sent: 0, failed: 0, removed: 0, configured };

  if (summary.total === 0) {
    return { skipped: "nothing_due", push: noPush, emailFallback: "not_needed", title: summary.title };
  }

  let push: PushResult = { sent: 0, failed: 0, removed: 0 };
  if (configured || deps.pushSender) {
    try {
      push = await sendPushToAll(
        deps.store,
        {
          title: summary.title,
          body: summary.body,
          url: summary.url,
          tag: `ridecare-daily-${deps.today}`,
        },
        deps.pushSender
      );
    } catch {
      push = { sent: 0, failed: 1, removed: 0 };
    }
  }

  let emailFallback: CheckinResult["emailFallback"] = "not_needed";
  if (push.sent === 0) {
    if (!deps.emailFallbackEnabled) emailFallback = "off";
    else if (!deps.sendEmail) emailFallback = "not_configured";
    else {
      try {
        const delivered = await deps.sendEmail({
          subject: summary.title,
          text: `${summary.body}\n\nOpen Messages: ${deps.origin}${summary.url}`,
        });
        emailFallback = delivered ? "sent" : "not_configured";
      } catch {
        emailFallback = "failed";
      }
    }
  }

  return { push: { ...push, configured }, emailFallback, title: summary.title };
}
