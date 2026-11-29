import test from "node:test";
import assert from "node:assert/strict";

import {
  allFreeServicesDoneOn,
  careCheckupDates,
  generateScootyServices,
  runDailyMaintenance,
} from "@/lib/schedule";
import {
  DEFAULT_TEMPLATES,
  mergeDefaultTemplates,
  splitBilingualMessage,
} from "@/lib/templates";
import type {
  AppSettings,
  Reminder,
  ReminderType,
  RideCareDatabase,
  ServiceRecord,
} from "@/types/ridecare";

const SETTINGS: AppSettings = {
  id: "default",
  owner_name: "Picklu",
  business_name: "RideCare Motors",
  sender_email: "owner@ridecare.example",
  google_review_link: "",
  booking_link: "https://book.example/ridecare",
  updated_at: "2026-01-01T00:00:00.000Z",
};
const TEMPLATES = DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: "2026-01-01T00:00:00.000Z" }));

function makeDb(over: Partial<RideCareDatabase> = {}): RideCareDatabase {
  return {
    customers: [
      { id: "c-1", name: "Subhajit Sen", phone: "9830012345", email: null, address: null, notes: "", dob: null, created_at: "2026-01-01T00:00:00.000Z" },
    ],
    scooties: [
      { id: "sc-1", customer_id: "c-1", model: "Honda Activa 6G", delivery_date: "2026-03-01", last_km: 0, created_at: "2026-03-01T00:00:00.000Z" },
    ],
    services: generateScootyServices("sc-1", "2026-03-01"),
    loans: [],
    reminders: [],
    activity: [],
    templates: TEMPLATES,
    settings: SETTINGS,
    ...over,
  };
}

function setService(db: RideCareDatabase, number: number, patch: Partial<ServiceRecord>): RideCareDatabase {
  return { ...db, services: db.services.map((s) => (s.number === number ? { ...s, ...patch } : s)) };
}
const done = (db: RideCareDatabase, n: number, d: string) =>
  setService(db, n, { status: "done", done_date: d, km_at_service: 500 * n });
const undo = (db: RideCareDatabase, n: number) =>
  setService(db, n, { status: "pending", done_date: null, km_at_service: null });
const allDone = (d3 = "2026-06-10") =>
  done(done(done(makeDb(), 1, "2026-04-10"), 2, "2026-05-10"), 3, d3);

const advice = (db: RideCareDatabase) => db.reminders.filter((r) => r.type === "free_services_complete");
const checkups = (db: RideCareDatabase) => db.reminders.filter((r) => r.type === "care_checkup_reminder");
const markSent = (db: RideCareDatabase, type: ReminderType): RideCareDatabase => ({
  ...db,
  reminders: db.reminders.map((r): Reminder =>
    r.type === type ? { ...r, status: "sent", channel: "whatsapp", sent_at: "2026-06-13T05:00:00.000Z" } : r
  ),
});

test("CK1. All 3 free services done creates one bilingual care message, 3 days after the last one", () => {
  const db = runDailyMaintenance(allDone(), "2026-06-10").db;
  const msgs = advice(db);
  assert.equal(msgs.length, 1);
  const m = msgs[0];
  assert.equal(m.due_date, "2026-06-13");
  assert.equal(m.status, "pending");
  assert.equal(m.ref_id, "sc-1");
  assert.equal(m.customer_id, "c-1");
  const { en, bn } = splitBilingualMessage(m.message_text);
  assert.match(en, /Subhajit Sen/);
  assert.match(en, /All 3 free services/);
  assert.match(en, /technician/);
  assert.match(en, /battery/);
  assert.match(en, /trouble-free/);
  assert.ok(/[\u{1F300}-\u{1FAFF}]/u.test(en), "has emojis");
  assert.ok(bn.includes("ব্যাটারি") && bn.includes("টেকনিশিয়ান") && bn.includes("ঝামেলামুক্ত"));
  assert.ok(m.message_text.indexOf("বাংলা:") > m.message_text.indexOf("Congratulations"), "English first");
  assert.doesNotMatch(m.message_text, /\{[a-z_]+\}/, "no unfilled placeholders");
});

test("CK2. Fewer than 3 free services done, or paid/void services, trigger nothing", () => {
  const two = done(done(makeDb(), 1, "2026-04-10"), 2, "2026-05-10");
  let db = runDailyMaintenance(two, "2026-06-10").db;
  assert.equal(advice(db).length, 0);
  assert.equal(checkups(db).length, 0);

  const paid = setService(two, 3, { status: "paid", done_date: "2026-06-10" });
  assert.equal(allFreeServicesDoneOn(paid.services, "sc-1"), null);
  db = runDailyMaintenance(paid, "2026-06-10").db;
  assert.equal(advice(db).length + checkups(db).length, 0);

  const voided = setService(two, 3, { status: "void" });
  db = runDailyMaintenance(voided, "2026-06-10").db;
  assert.equal(advice(db).length + checkups(db).length, 0);

  assert.equal(allFreeServicesDoneOn(allDone("2026-06-10").services, "sc-1"), "2026-06-10");
  assert.equal(allFreeServicesDoneOn(allDone("2026-06-10").services, "other"), null);
});

test("CK3. Check-ups are due every 4 months from the last free service, month-end safe", () => {
  const dates = careCheckupDates("2026-06-10");
  assert.deepEqual(dates.slice(0, 4), ["2026-10-10", "2027-02-10", "2027-06-10", "2027-10-10"]);
  assert.deepEqual(careCheckupDates("2026-10-31").slice(0, 3), ["2027-02-28", "2027-06-30", "2027-10-31"]);

  const db = runDailyMaintenance(allDone(), "2026-06-10").db;
  assert.equal(checkups(db).length, 1, "only the next check-up is scheduled at a time");
  assert.equal(checkups(db)[0].due_date, "2026-10-10");
  assert.equal(checkups(db)[0].status, "pending");
  const { en, bn } = splitBilingualMessage(checkups(db)[0].message_text);
  assert.match(en, /check-up/);
  assert.match(en, /battery/);
  assert.ok(en.includes("https://book.example/ridecare"));
  assert.ok(bn.includes("চেক-আপ") && bn.includes("ব্যাটারি"));
  assert.doesNotMatch(checkups(db)[0].message_text, /\{[a-z_]+\}/);
});

test("CK4. Next cycle appears after the previous is sent or skipped, never before, never twice", () => {
  let db = runDailyMaintenance(allDone(), "2026-06-10").db;
  db = runDailyMaintenance(db, "2026-10-10").db;
  assert.equal(checkups(db).length, 1, "pending check-up stays and is not duplicated");

  db = markSent(db, "care_checkup_reminder");
  db = runDailyMaintenance(db, "2026-10-10").db;
  assert.equal(checkups(db).length, 1, "sent check-up is not followed by a same-day extra");
  assert.equal(checkups(db)[0].status, "sent");

  db = runDailyMaintenance(db, "2027-02-05").db;
  assert.deepEqual(checkups(db).map((r) => r.due_date).sort(), ["2026-10-10", "2027-02-10"]);
  assert.equal(checkups(db).filter((r) => r.status === "sent").length, 1);

  const skipped: RideCareDatabase = {
    ...db,
    reminders: db.reminders.map((r): Reminder => (r.type === "care_checkup_reminder" && r.status === "pending" ? { ...r, status: "skipped" } : r)),
  };
  const again = runDailyMaintenance(skipped, "2027-02-12").db;
  assert.equal(checkups(again).length, 2, "skipped cycle is not recreated");
  assert.equal(runDailyMaintenance(again, "2027-02-12").result.generatedRemindersCount, 0);
});

test("CK5. Running maintenance repeatedly never duplicates the care message or check-up", () => {
  let db = runDailyMaintenance(allDone(), "2026-06-10").db;
  for (const day of ["2026-06-10", "2026-06-11", "2026-06-13", "2026-06-20"]) {
    const res = runDailyMaintenance(db, day);
    db = res.db;
    assert.equal(advice(db).length, 1);
    assert.equal(checkups(db).length, 1);
  }
  assert.equal(advice(db)[0].due_date, "2026-06-13");
});

test("CK6. Undo removes unsent care messages; redo on any day never stacks; sent history stays", () => {
  let db = runDailyMaintenance(allDone(), "2026-06-10").db;
  db = runDailyMaintenance(undo(db, 3), "2026-06-10").db;
  assert.equal(advice(db).length, 0);
  assert.equal(checkups(db).length, 0);

  db = runDailyMaintenance(done(db, 3, "2026-06-12"), "2026-06-12").db;
  assert.equal(advice(db).length, 1);
  assert.equal(advice(db)[0].due_date, "2026-06-15");
  assert.equal(checkups(db).length, 1);
  assert.equal(checkups(db)[0].due_date, "2026-10-12");

  db = markSent(markSent(db, "free_services_complete"), "care_checkup_reminder");
  db = runDailyMaintenance(undo(db, 3), "2026-06-15").db;
  assert.equal(advice(db).length, 1, "sent care message is kept");
  db = runDailyMaintenance(done(db, 3, "2026-06-14"), "2026-06-14").db;
  assert.equal(advice(db).length, 1, "no second care message after redo");
  assert.equal(advice(db)[0].status, "sent");
  assert.equal(checkups(db).filter((r) => r.status === "pending").length, 0, "no stacked check-up for the shifted date");
  assert.equal(checkups(db).length, 1);
});

test("CK7. Does not touch other customers, sent messages or customised templates", () => {
  const other = {
    ...makeDb(),
    customers: [
      ...makeDb().customers,
      { id: "c-2", name: "Ritu Das", phone: "9830099999", email: null, address: null, notes: "", dob: null, created_at: "2026-01-01T00:00:00.000Z" },
    ],
    scooties: [
      ...makeDb().scooties,
      { id: "sc-2", customer_id: "c-2", model: "TVS Jupiter", delivery_date: "2026-03-01", last_km: 0, created_at: "2026-03-01T00:00:00.000Z" },
    ],
    services: [...allDone().services, ...generateScootyServices("sc-2", "2026-03-01")],
  };
  const sentOld: Reminder = {
    id: "old-1", customer_id: "c-2", type: "service_completed", ref_id: "x", due_date: "2026-05-01",
    status: "sent", channel: "sms", sent_at: "2026-05-01T05:00:00.000Z", opened_at: null, opened_channel: null,
    channel_log: {}, message_text: "old text", created_at: "2026-05-01T00:00:00.000Z",
  };
  const res = runDailyMaintenance({ ...other, reminders: [sentOld] }, "2026-06-10").db;
  assert.equal(res.reminders.find((r) => r.id === "old-1")?.message_text, "old text");
  assert.ok(advice(res).every((r) => r.customer_id === "c-1"));
  assert.ok(checkups(res).every((r) => r.customer_id === "c-1"));

  const custom = TEMPLATES.map((t) =>
    t.type === "care_checkup_reminder" || t.type === "free_services_complete"
      ? { ...t, text_en: `Custom ${t.type} {customer_name}`, text_bn: "কাস্টম {customer_name}" }
      : t
  );
  const withCustom = runDailyMaintenance({ ...allDone(), templates: custom }, "2026-06-10").db;
  assert.match(advice(withCustom)[0].message_text, /Custom free_services_complete Subhajit Sen/);
  assert.match(checkups(withCustom)[0].message_text, /Custom care_checkup_reminder Subhajit Sen/);
});

test("CK8. mergeDefaultTemplates adds the two new templates and keeps edited ones", () => {
  const stored = TEMPLATES.filter((t) => t.type !== "free_services_complete" && t.type !== "care_checkup_reminder");
  const merged = mergeDefaultTemplates(stored, "2026-07-10T00:00:00.000Z");
  assert.ok(merged.some((t) => t.type === "free_services_complete"));
  assert.ok(merged.some((t) => t.type === "care_checkup_reminder"));

  const edited = TEMPLATES.map((t) => (t.type === "care_checkup_reminder" ? { ...t, text_en: "Owner wording {customer_name}" } : t));
  const kept = mergeDefaultTemplates(edited, "2026-07-10T00:00:00.000Z");
  assert.equal(kept.find((t) => t.type === "care_checkup_reminder")?.text_en, "Owner wording {customer_name}");
});
