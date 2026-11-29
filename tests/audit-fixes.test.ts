import test from "node:test";
import assert from "node:assert/strict";

import { effectiveSenderEmail, isPlaceholderEmail, normalizeIndianPhone } from "@/lib/utils";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { runDailyCheckin } from "@/lib/daily-checkin";
import { isExpiredPushError } from "@/lib/push";
import { applyLoanEdits } from "@/lib/loan";
import { DEFAULT_TEMPLATES, renderBilingualMessage } from "@/lib/templates";
import { refreshPendingReminderMessages } from "@/lib/schedule";
import type { PushStore, StoredPushSubscription } from "@/lib/push-store";

test("H1: seeded placeholder sender_email is ignored and falls back to GMAIL_USER", () => {
  assert.equal(isPlaceholderEmail(""), true);
  assert.equal(isPlaceholderEmail("ridecare.motors@gmail.com"), true);
  assert.equal(isPlaceholderEmail("foo@example.com"), true);
  assert.equal(isPlaceholderEmail("biswajitpowerhub@gmail.com"), false);

  assert.equal(
    effectiveSenderEmail("ridecare.motors@gmail.com", "biswajitpowerhub@gmail.com"),
    "biswajitpowerhub@gmail.com"
  );
  assert.equal(
    effectiveSenderEmail("", "biswajitpowerhub@gmail.com"),
    "biswajitpowerhub@gmail.com"
  );
  assert.equal(
    effectiveSenderEmail("owner@showroom.in", "biswajitpowerhub@gmail.com"),
    "owner@showroom.in"
  );
  assert.equal(effectiveSenderEmail("ridecare.motors@gmail.com", ""), "");
});

test("H2: fetchAllPages reads past PostgREST 1,000-row cap cleanly", async () => {
  const dataset = Array.from({ length: 2540 }, (_, i) => ({ id: i }));
  const calls: Array<[number, number]> = [];
  const res = await fetchAllPages(async (from, to) => {
    calls.push([from, to]);
    return { data: dataset.slice(from, to + 1), error: null };
  });
  assert.equal(res.error, null);
  assert.equal(res.data.length, 2540);
  assert.deepEqual(calls, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ]);

  const exact = Array.from({ length: 2000 }, (_, i) => ({ id: i }));
  const exactRes = await fetchAllPages(async (from, to) => ({
    data: exact.slice(from, to + 1),
    error: null,
  }));
  assert.equal(exactRes.data.length, 2000);

  const errRes = await fetchAllPages(async (from) =>
    from === 0
      ? { data: exact.slice(0, 1000), error: null }
      : { data: null, error: { message: "boom" } }
  );
  assert.equal(errRes.error?.message, "boom");
});

test("H3: daily check-in uses a date-scoped notification tag so each day alerts cleanly", async () => {
  const subs: StoredPushSubscription[] = [
    { endpoint: "https://push.example/1", p256dh: "k", auth: "a", user_agent: "test" },
  ];
  const store: PushStore = {
    list: async () => subs,
    save: async (sub) => {
      subs.push(sub);
    },
    remove: async () => {},
    touch: async () => {},
  };
  let sentTag = "";
  const res = await runDailyCheckin({
    store,
    reminders: [
      {
        id: "r1",
        customer_id: "c1",
        ref_id: "s1",
        type: "service_due",
        due_date: "2026-11-29",
        status: "pending",
        channel: null,
        sent_at: null,
        message_text: "hi",
        created_at: "2026-11-29T00:00:00Z",
      },
    ],
    today: "2026-11-29",
    origin: "https://ridecare-beta.vercel.app",
    emailFallbackEnabled: false,
    pushConfigured: true,
    pushSender: async (_sub, body) => {
      const parsed = JSON.parse(body) as { tag?: string };
      sentTag = parsed.tag || "";
    },
  });
  assert.equal(res.push.sent, 1);
  assert.equal(sentTag, "ridecare-daily-2026-11-29");
});

test("M1: isExpiredPushError prunes 401/403/404/410 push subscriptions", () => {
  assert.equal(isExpiredPushError({ statusCode: 401 }), true);
  assert.equal(isExpiredPushError({ statusCode: 403 }), true);
  assert.equal(isExpiredPushError({ statusCode: 404 }), true);
  assert.equal(isExpiredPushError({ statusCode: 410 }), true);
  assert.equal(isExpiredPushError({ statusCode: 429 }), false);
  assert.equal(isExpiredPushError({ statusCode: 500 }), false);
});

test("M9: changing loan company without changing next_emi_date syncs emi_day to new company rule", () => {
  const bajaj = {
    id: "l1",
    customer_id: "c1",
    scooty_id: "s1",
    company: "Bajaj Finance",
    emi_amount: 3200,
    tenure_months: 12,
    emis_paid: 2,
    next_emi_date: "2026-12-01",
    emi_day: 1,
    status: "active" as const,
    created_at: "2026-10-01T00:00:00Z",
  };
  const switched = applyLoanEdits(bajaj, { company: "Akasa Finance" });
  assert.equal(switched.company, "Akasa Finance");
  assert.equal(switched.emi_day, 5);

  const customDate = applyLoanEdits(bajaj, { company: "Akasa Finance", next_emi_date: "2026-12-12" });
  assert.equal(customDate.emi_day, 12);
});

test("L2 & L6: normalizeIndianPhone handles 910... and single-line templates strip placeholder links", () => {
  assert.equal(normalizeIndianPhone("+91 098300 12345"), "919830012345");
  assert.equal(normalizeIndianPhone("09830012345"), "919830012345");
  assert.equal(normalizeIndianPhone("9830012345"), "919830012345");

  const rendered = renderBilingualMessage(
    [
      {
        type: "google_review_service",
        label: "Google Review",
        text_en: "Thanks {customer_name}! Rate us on Google: {google_review_link}",
        text_bn: "ধন্যবাদ {customer_name}! গুগলে আপনার মতামত জানান: {google_review_link}",
        updated_at: "2026-11-29T00:00:00Z",
      },
    ],
    "google_review_service",
    {
      customer_name: "Ananya",
      settings: {
        business_name: "Biswajit Power Hub",
        google_review_link: "",
        booking_link: "",
      },
    }
  );
  assert.equal(rendered.includes("{google_review_link}"), false);
  assert.equal(rendered.includes("on Google!"), true);
});

test("Refresh pending messages re-renders pending reminders without touching sent, skipped, or festival wishes", () => {
  const settings = {
    id: "default",
    owner_name: "Owner",
    business_name: "Biswajit Power Hub",
    sender_email: "",
    google_review_link: "https://g.page/r/biswajit/review",
    booking_link: "",
    updated_at: "2026-11-29T00:00:00Z",
  };
  const templates = DEFAULT_TEMPLATES.map((t) => ({
    ...t,
    updated_at: "2026-11-29T00:00:00Z",
  }));
  const pendingDue = {
    id: "rem-pending",
    customer_id: "c1",
    type: "delivery_thanks" as const,
    ref_id: "s1",
    due_date: "2026-11-29",
    status: "pending" as const,
    channel: null,
    sent_at: null,
    channel_log: {},
    message_text: "OLD MESSAGE",
    created_at: "2026-11-29T00:00:00Z",
  };
  const sentDue = {
    ...pendingDue,
    id: "rem-sent",
    type: "google_review_delivery" as const,
    due_date: "2026-12-02",
    status: "sent" as const,
    message_text: "SENT DO NOT CHANGE",
  };
  const skippedDue = {
    ...pendingDue,
    id: "rem-skipped",
    status: "skipped" as const,
    message_text: "SKIPPED DO NOT CHANGE",
  };
  const festivalDue = {
    ...pendingDue,
    id: "rem-fest",
    type: "festival_wish" as const,
    ref_id: "fest-1",
    message_text: "CUSTOM FESTIVAL WISH",
  };

  const res = refreshPendingReminderMessages(
    {
      customers: [
        {
          id: "c1",
          name: "Ananya",
          phone: "9830012345",
          email: null,
          address: null,
          notes: "",
          created_at: "2026-11-29T00:00:00Z",
        },
      ],
      scooties: [
        {
          id: "s1",
          customer_id: "c1",
          model: "Honda Activa 6G",
          delivery_date: "2026-11-29",
          last_km: 0,
          created_at: "2026-11-29T00:00:00Z",
        },
      ],
      services: [],
      loans: [],
      reminders: [pendingDue, sentDue, skippedDue, festivalDue],
      activity: [],
      templates,
      settings,
    },
    "2026-11-29"
  );

  assert.equal(res.updated.length, 1);
  assert.equal(res.updated[0].id, "rem-pending");
  assert.equal(res.reminders.find((r) => r.id === "rem-pending")?.message_text.includes("Biswajit Power Hub"), true);
  assert.equal(res.reminders.find((r) => r.id === "rem-sent")?.message_text, "SENT DO NOT CHANGE");
  assert.equal(res.reminders.find((r) => r.id === "rem-skipped")?.message_text, "SKIPPED DO NOT CHANGE");
  assert.equal(res.reminders.find((r) => r.id === "rem-fest")?.message_text, "CUSTOM FESTIVAL WISH");
});
