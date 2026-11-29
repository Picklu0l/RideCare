import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import * as webpush from "web-push";

import { buildDailySummary } from "@/lib/daily-summary";
import { runDailyCheckin } from "@/lib/daily-checkin";
import { sendPushToAll, type PushSender } from "@/lib/push";
import type { PushStore, StoredPushSubscription } from "@/lib/push-store";
import { APP_VERSION } from "@/lib/version";
import type { Reminder, ReminderStatus, ReminderType } from "@/types/ridecare";

const TODAY = "2026-07-10";

function rem(type: ReminderType, due: string, status: ReminderStatus = "pending"): Reminder {
  return {
    id: `${type}-${due}-${Math.random()}`,
    customer_id: "c1",
    type,
    ref_id: null,
    due_date: due,
    status,
    channel: "whatsapp",
    sent_at: null,
    message_text: "x",
    created_at: "2026-07-01T00:00:00.000Z",
  };
}

function memoryStore(subs: StoredPushSubscription[]) {
  const state = { subs: [...subs], touched: [] as string[], removed: [] as string[] };
  const store: PushStore = {
    async list() {
      return [...state.subs];
    },
    async save(sub) {
      state.subs = [...state.subs.filter((s) => s.endpoint !== sub.endpoint), sub];
    },
    async remove(endpoints) {
      state.removed.push(...endpoints);
      state.subs = state.subs.filter((s) => !endpoints.includes(s.endpoint));
    },
    async touch(endpoints) {
      state.touched.push(...endpoints);
    },
  };
  return { store, state };
}

const sub = (n: number): StoredPushSubscription => ({
  endpoint: `https://push.example/${n}`,
  p256dh: "p",
  auth: "a",
});

test("AF: summary title reads like the owner's example and counts only pending, not-future reminders", () => {
  const reminders = [
    ...Array.from({ length: 5 }, () => rem("service_due", TODAY)),
    ...Array.from({ length: 2 }, () => rem("emi_reminder", "2026-07-08")),
    rem("birthday_wish", "2026-07-20"),
    rem("service_due", TODAY, "sent"),
    rem("service_due", TODAY, "skipped"),
  ];
  const s = buildDailySummary(reminders, TODAY);
  assert.equal(s.dueToday, 5);
  assert.equal(s.overdue, 2);
  assert.equal(s.title, "🛵 RideCare: 5 reminders due today, 2 overdue");
  assert.equal(s.url, "/messages");
  assert.match(s.body, /5 services/);
  assert.match(s.body, /2 EMI/);
});

test("AG: summary wording for single, overdue-only and nothing due", () => {
  assert.equal(
    buildDailySummary([rem("service_due", TODAY)], TODAY).title,
    "🛵 RideCare: 1 reminder due today"
  );
  assert.equal(
    buildDailySummary([rem("emi_reminder", "2026-07-01"), rem("emi_reminder", "2026-07-02")], TODAY).title,
    "🛵 RideCare: 2 reminders overdue"
  );
  assert.equal(buildDailySummary([], TODAY).total, 0);
});

test("AH: nothing due means no push and no email", async () => {
  const { store } = memoryStore([sub(1)]);
  let calls = 0;
  const sender: PushSender = async () => {
    calls += 1;
  };
  const sentEmails: string[] = [];
  const result = await runDailyCheckin({
    store,
    reminders: [rem("service_due", "2026-07-30"), rem("service_due", TODAY, "sent")],
    today: TODAY,
    origin: "https://app.example",
    emailFallbackEnabled: true,
    sendEmail: async ({ subject }) => {
      sentEmails.push(subject);
      return true;
    },
    pushSender: sender,
    pushConfigured: true,
  });
  assert.equal(result.skipped, "nothing_due");
  assert.equal(calls, 0);
  assert.equal(sentEmails.length, 0);
});

test("AI: push goes to every device with the summary payload; email fallback is not used", async () => {
  const { store, state } = memoryStore([sub(1), sub(2)]);
  const bodies: Record<string, unknown>[] = [];
  const sender: PushSender = async (_s, body, options) => {
    bodies.push(JSON.parse(body));
    assert.ok(options.TTL > 0);
  };
  let emailed = false;
  const result = await runDailyCheckin({
    store,
    reminders: [rem("service_due", TODAY), rem("emi_reminder", "2026-07-09")],
    today: TODAY,
    origin: "https://app.example",
    emailFallbackEnabled: true,
    sendEmail: async () => {
      emailed = true;
      return true;
    },
    pushSender: sender,
    pushConfigured: true,
  });
  assert.equal(result.push.sent, 2);
  assert.equal(result.emailFallback, "not_needed");
  assert.equal(emailed, false);
  assert.equal(bodies[0].title, "🛵 RideCare: 1 reminder due today, 1 overdue");
  assert.equal(bodies[0].url, "/messages");
  assert.equal(state.touched.length, 2);
});

test("AJ: expired subscriptions (404/410) are removed, other failures are kept", async () => {
  const { store, state } = memoryStore([sub(1), sub(2), sub(3), sub(4)]);
  const sender: PushSender = async (s) => {
    if (s.endpoint.endsWith("/1")) throw Object.assign(new Error("gone"), { statusCode: 410 });
    if (s.endpoint.endsWith("/2")) throw Object.assign(new Error("not found"), { statusCode: 404 });
    if (s.endpoint.endsWith("/3")) throw Object.assign(new Error("busy"), { statusCode: 503 });
  };
  const result = await sendPushToAll(store, { title: "t", body: "b", url: "/messages" }, sender);
  assert.equal(result.sent, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.removed, 2);
  assert.match(String(result.errors?.[0]), /^503: busy/);
  assert.deepEqual(state.removed.sort(), ["https://push.example/1", "https://push.example/2"]);
  assert.deepEqual(
    state.subs.map((s) => s.endpoint).sort(),
    ["https://push.example/3", "https://push.example/4"]
  );
});

test("AK: email fallback sends the summary only when push reached nobody and the switch is on", async () => {
  const base = {
    reminders: [rem("service_due", TODAY), rem("service_due", TODAY)],
    today: TODAY,
    origin: "https://app.example",
  };
  const mails: { subject: string; text: string }[] = [];
  const sendEmail = async (m: { subject: string; text: string }) => {
    mails.push(m);
    return true;
  };

  const noDevices = await runDailyCheckin({
    ...base,
    store: memoryStore([]).store,
    emailFallbackEnabled: true,
    sendEmail,
    pushConfigured: true,
    pushSender: async () => {},
  });
  assert.equal(noDevices.emailFallback, "sent");
  assert.equal(mails.length, 1);
  assert.equal(mails[0].subject, "🛵 RideCare: 2 reminders due today");
  assert.match(mails[0].text, /https:\/\/app\.example\/messages/);

  const off = await runDailyCheckin({
    ...base,
    store: memoryStore([]).store,
    emailFallbackEnabled: false,
    sendEmail,
    pushConfigured: false,
  });
  assert.equal(off.emailFallback, "off");
  assert.equal(mails.length, 1);

  const notConfigured = await runDailyCheckin({
    ...base,
    store: memoryStore([]).store,
    emailFallbackEnabled: true,
    pushConfigured: false,
  });
  assert.equal(notConfigured.emailFallback, "not_configured");

  const allFailed = await runDailyCheckin({
    ...base,
    store: memoryStore([sub(1)]).store,
    emailFallbackEnabled: true,
    sendEmail,
    pushConfigured: true,
    pushSender: async () => {
      throw Object.assign(new Error("gone"), { statusCode: 410 });
    },
  });
  assert.equal(allFailed.emailFallback, "sent");
  assert.equal(allFailed.push.removed, 1);
});

test("AL: generated VAPID keys produce a valid encrypted Web Push request", () => {
  const keys = webpush.generateVAPIDKeys();
  webpush.setVapidDetails("mailto:owner@example.com", keys.publicKey, keys.privateKey);
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: {
      p256dh: ecdh.getPublicKey().toString("base64url"),
      auth: crypto.randomBytes(16).toString("base64url"),
    },
  };
  const payload = JSON.stringify({ title: "🛵 RideCare: 5 reminders due today, 2 overdue", url: "/messages" });
  const details = webpush.generateRequestDetails(subscription, payload, { TTL: 60 });
  assert.equal(details.method, "POST");
  assert.equal(details.headers["Content-Encoding"], "aes128gcm");
  assert.match(String(details.headers.Authorization), /^vapid t=.+, k=.+/);
  assert.ok(Buffer.isBuffer(details.body) && details.body.length > payload.length);
});

test("AM: version is 1.1.0 everywhere and the service worker cache follows it", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const sw = fs.readFileSync("public/sw.js", "utf8");
  const changelog = fs.readFileSync("CHANGELOG.md", "utf8");
  assert.equal(APP_VERSION, "1.1.0");
  assert.equal(pkg.version, APP_VERSION);
  assert.match(sw, new RegExp(`const VERSION = "${APP_VERSION.replace(/\./g, "\\.")}"`));
  assert.match(sw, /ridecare-shell-v\$\{VERSION\}/);
  assert.match(changelog, new RegExp(`^## ${APP_VERSION.replace(/\./g, "\\.")}`, "m"));
});

test("AN: service worker handles push and opens Messages on tap", () => {
  const sw = fs.readFileSync("public/sw.js", "utf8");
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /showNotification/);
  assert.match(sw, /addEventListener\("notificationclick"/);
  assert.match(sw, /payload\.url \|\| "\/messages"/);
  assert.match(sw, /openWindow/);
  assert.doesNotMatch(sw, /url\.pathname\.startsWith\("\/api\/"\)\s*\)\s*\{\s*event\.respondWith/);
});

test("AO: migration 011 is additive with owner-only RLS", () => {
  const sql = fs.readFileSync("supabase/migrations/011_push_subscriptions.sql", "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.push_subscriptions/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /public\.is_ridecare_owner\(\)/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS daily_email_fallback/);
  assert.doesNotMatch(sql, /\bDELETE\s+FROM\b|\bTRUNCATE\b|\bDROP\s+TABLE\b|\bDROP\s+COLUMN\b/i);
});

test("AP: vercel cron still runs at 03:00 UTC (8:30 AM IST)", () => {
  const vercel = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
  assert.equal(vercel.crons[0].path, "/api/cron/daily");
  assert.equal(vercel.crons[0].schedule, "0 3 * * *");
});
