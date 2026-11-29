import * as webpush from "web-push";
import type { PushStore, StoredPushSubscription } from "@/lib/push-store";

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export type PushSender = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  body: string,
  options: { TTL: number; urgency: "low" | "normal" | "high"; topic?: string }
) => Promise<unknown>;

export interface PushResult {
  sent: number;
  failed: number;
  removed: number;
  errors?: string[];
}

export function isPushConfigured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim() &&
      process.env.VAPID_SUBJECT?.trim()
  );
}

export function getVapidPublicKey(): string {
  return process.env.VAPID_PUBLIC_KEY?.trim() ?? "";
}

function defaultSender(): PushSender {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!.trim(),
    process.env.VAPID_PUBLIC_KEY!.trim(),
    process.env.VAPID_PRIVATE_KEY!.trim()
  );
  return (subscription, body, options) => webpush.sendNotification(subscription, body, options);
}

export function isExpiredPushError(err: unknown): boolean {
  const status = (err as { statusCode?: number } | null)?.statusCode;
  return status === 401 || status === 403 || status === 404 || status === 410;
}

/**
 * Sends one notification to every stored subscription. Subscriptions the push service reports as
 * gone (404/410) or VAPID-mismatched/unauthorized (401/403) are deleted; other errors are kept.
 */
export async function sendPushToAll(
  store: PushStore,
  payload: PushPayload,
  sender?: PushSender
): Promise<PushResult> {
  const subs = await store.list();
  if (subs.length === 0) return { sent: 0, failed: 0, removed: 0 };
  const send = sender ?? defaultSender();
  const body = JSON.stringify(payload);

  const ok: string[] = [];
  const expired: string[] = [];
  let failed = 0;
  const errors: string[] = [];

  await Promise.all(
    subs.map(async (sub: StoredPushSubscription) => {
      try {
        await send(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 6 * 60 * 60, urgency: "normal", topic: "ridecare-daily" }
        );
        ok.push(sub.endpoint);
      } catch (err) {
        if (isExpiredPushError(err)) expired.push(sub.endpoint);
        else {
          failed += 1;
          const status = (err as { statusCode?: number } | null)?.statusCode;
          const message = err instanceof Error ? err.message : "send failed";
          if (errors.length < 3) errors.push(status ? `${status}: ${message}` : message);
        }
      }
    })
  );

  await store.remove(expired);
  await store.touch(ok);
  return { sent: ok.length, failed, removed: expired.length, ...(errors.length ? { errors } : {}) };
}
