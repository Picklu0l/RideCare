import test from "node:test";
import assert from "node:assert/strict";

import { generateScootyServices, runDailyMaintenance } from "@/lib/schedule";
import { buildLoan } from "@/lib/loan";
import { DEFAULT_TEMPLATES } from "@/lib/templates";
import {
  bucketReminders,
  channelBadgeLabel,
  isDueForAutoEmail,
  latestChannel,
  usedChannels,
  withChannelUsed,
} from "@/lib/reminder-channels";
import type { AppSettings, Reminder, RideCareDatabase } from "@/types/ridecare";

const TODAY = "2026-06-15";

const SETTINGS: AppSettings = {
  id: "default",
  owner_name: "Picklu",
  business_name: "RideCare Motors",
  sender_email: "owner@ridecare.example",
  google_review_link: "",
  booking_link: "",
  updated_at: "2026-01-01T00:00:00.000Z",
};

function rem(overrides: Partial<Reminder> & { id: string }): Reminder {
  return {
    customer_id: "c-1",
    type: "service_due",
    ref_id: null,
    due_date: TODAY,
    status: "pending",
    channel: null,
    sent_at: null,
    opened_at: null,
    opened_channel: null,
    channel_log: {},
    message_text: "Hello\n\nবাংলা:\nনমস্কার",
    created_at: "2026-06-01T00:00:00.000Z",
    ...overrides,
  };
}

// The dashboard and the sidebar badge both count `status === "pending" && due_date <= today`.
function dashboardPendingCount(reminders: Reminder[]) {
  return reminders.filter((r) => r.status === "pending" && r.due_date <= TODAY).length;
}

test("A. Using channels only logs a badge: status, channel and sent_at never change", () => {
  const base = rem({ id: "r-1" });
  const afterWa = withChannelUsed(base, "whatsapp", "2026-06-15T04:00:00.000Z");
  const afterSms = withChannelUsed(afterWa, "sms", "2026-06-15T04:05:00.000Z");
  const afterEmail = withChannelUsed(afterSms, "email", "2026-06-15T04:10:00.000Z");

  for (const r of [afterWa, afterSms, afterEmail]) {
    assert.equal(r.status, "pending");
    assert.equal(r.channel, null);
    assert.equal(r.sent_at, null);
  }
  assert.deepEqual(
    usedChannels(afterEmail).map((u) => u.label),
    ["WhatsApp opened", "SMS opened", "Email sent"]
  );
  assert.equal(base.channel_log && Object.keys(base.channel_log).length, 0, "input is not mutated");
  assert.equal(channelBadgeLabel("sms"), "SMS opened");
});

test("B. Re-using a channel keeps one badge and refreshes its time", () => {
  let r = rem({ id: "r-1" });
  r = withChannelUsed(r, "whatsapp", "2026-06-15T04:00:00.000Z");
  r = withChannelUsed(r, "whatsapp", "2026-06-15T05:00:00.000Z");
  const used = usedChannels(r);
  assert.equal(used.length, 1);
  assert.equal(used[0].at, "2026-06-15T05:00:00.000Z");
  assert.equal(latestChannel(r), "whatsapp");
  assert.equal(latestChannel(rem({ id: "r-2" })), null);
  const mixed = withChannelUsed(r, "email", "2026-06-15T06:00:00.000Z");
  assert.equal(latestChannel(mixed), "email");
});

test("C. Legacy opened_at memory still shows as a channel badge", () => {
  const legacy = rem({
    id: "r-1",
    channel_log: undefined,
    opened_at: "2026-06-15T03:00:00.000Z",
    opened_channel: "sms",
  });
  assert.deepEqual(
    usedChannels(legacy).map((u) => u.channel),
    ["sms"]
  );
});

test("D. Bucketing depends on status only: opened or emailed reminders stay in To send", () => {
  const reminders: Reminder[] = [
    rem({ id: "plain" }),
    withChannelUsed(rem({ id: "wa" }), "whatsapp", "2026-06-15T04:00:00.000Z"),
    withChannelUsed(rem({ id: "sms" }), "sms", "2026-06-15T04:00:00.000Z"),
    withChannelUsed(rem({ id: "mail" }), "email", "2026-06-15T04:00:00.000Z"),
    withChannelUsed(
      withChannelUsed(withChannelUsed(rem({ id: "all3" }), "whatsapp", "2026-06-15T04:00:00.000Z"), "sms", "2026-06-15T04:01:00.000Z"),
      "email",
      "2026-06-15T04:02:00.000Z"
    ),
    withChannelUsed(rem({ id: "overdue", due_date: "2026-06-10" }), "email", "2026-06-12T04:00:00.000Z"),
    withChannelUsed(rem({ id: "future", due_date: "2026-06-20" }), "whatsapp", "2026-06-15T04:00:00.000Z"),
    rem({ id: "done", status: "sent", channel: "whatsapp", sent_at: "2026-06-14T04:00:00.000Z" }),
    rem({ id: "skip", status: "skipped" }),
  ];
  const b = bucketReminders(reminders, TODAY);
  assert.deepEqual(b.send.map((r) => r.id).sort(), ["all3", "mail", "overdue", "plain", "sms", "wa"]);
  assert.deepEqual(b.upcoming.map((r) => r.id), ["future"]);
  assert.deepEqual(b.done.map((r) => r.id).sort(), ["done", "skip"]);
  assert.equal(b.send.length, dashboardPendingCount(reminders), "Messages To send == dashboard/sidebar count");
});

test("E. Only Mark sent or Skip removes a reminder from To send", () => {
  let reminders = [
    withChannelUsed(withChannelUsed(rem({ id: "r-1" }), "whatsapp", "2026-06-15T04:00:00.000Z"), "email", "2026-06-15T04:05:00.000Z"),
    rem({ id: "r-2" }),
  ];
  assert.equal(bucketReminders(reminders, TODAY).send.length, 2);

  reminders = reminders.map((r) =>
    r.id === "r-1" ? { ...r, status: "sent", channel: latestChannel(r), sent_at: "2026-06-15T05:00:00.000Z" } : r
  );
  assert.deepEqual(bucketReminders(reminders, TODAY).send.map((r) => r.id), ["r-2"]);
  assert.equal(dashboardPendingCount(reminders), 1);
  assert.equal(reminders[0].channel, "email");
  assert.equal(usedChannels(reminders[0]).length, 2, "badges survive Mark sent and Reopen");
});

test("F. Auto-email cron guard: emails a due pending reminder once, never for done or already emailed", () => {
  assert.equal(isDueForAutoEmail(rem({ id: "r-1" }), TODAY), true);
  assert.equal(isDueForAutoEmail(withChannelUsed(rem({ id: "r-1" }), "email", "2026-06-15T02:00:00.000Z"), TODAY), false);
  assert.equal(isDueForAutoEmail(withChannelUsed(rem({ id: "r-1" }), "whatsapp", "2026-06-15T02:00:00.000Z"), TODAY), true);
  assert.equal(isDueForAutoEmail(rem({ id: "r-1", status: "sent" }), TODAY), false);
  assert.equal(isDueForAutoEmail(rem({ id: "r-1", status: "skipped" }), TODAY), false);
  assert.equal(isDueForAutoEmail(rem({ id: "r-1", due_date: "2026-06-16" }), TODAY), false);
  assert.equal(isDueForAutoEmail(rem({ id: "r-1", due_date: "2026-06-14" }), TODAY), false);
});

test("G. Daily maintenance never changes status or channel log of existing reminders", () => {
  const customer = {
    id: "c-1",
    name: "Subhajit Sen",
    phone: "9830012345",
    email: "s@example.com",
    address: null,
    notes: "",
    dob: null,
    created_at: "2026-01-01T00:00:00.000Z",
  };
  const scooty = {
    id: "sc-1",
    customer_id: "c-1",
    model: "Honda Activa 6G",
    delivery_date: "2026-06-10",
    last_km: 0,
    created_at: "2026-01-01T00:00:00.000Z",
  };
  const loan = buildLoan(
    { id: "ln-1", customer_id: "c-1", scooty_id: "sc-1", created_at: "2026-06-10T00:00:00.000Z" },
    { company: "Bajaj Finance", emi_amount: 3100, tenure_months: 12 },
    "2026-06-10"
  );
  const db: RideCareDatabase = {
    customers: [customer],
    scooties: [scooty],
    services: generateScootyServices("sc-1", "2026-06-10"),
    loans: [loan],
    reminders: [],
    activity: [],
    templates: DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: "2026-01-01T00:00:00.000Z" })),
    settings: SETTINGS,
  };

  const first = runDailyMaintenance(db, TODAY).db;
  assert.ok(first.reminders.length > 0);
  for (const r of first.reminders) assert.deepEqual(r.channel_log, {}, "new reminders start with an empty log");

  const touched = first.reminders.map((r, i) =>
    i === 0 ? withChannelUsed(withChannelUsed(r, "whatsapp", "2026-06-15T04:00:00.000Z"), "email", "2026-06-15T04:01:00.000Z") : r
  );
  const second = runDailyMaintenance({ ...first, reminders: touched }, TODAY).db;
  assert.deepEqual(second.reminders, touched);
  assert.equal(second.reminders[0].status, "pending");
});
