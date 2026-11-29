import test from "node:test";
import assert from "node:assert/strict";

import { generateScootyServices, runDailyMaintenance } from "@/lib/schedule";
import {
  advanceLoanOneCycle,
  buildLoan,
  defaultFirstEmiDate,
  effectiveEmiDay,
  emiScheduleFrom,
  normalizeLoan,
  rollLoanWithEvents,
  withNextEmiDate,
} from "@/lib/loan";
import {
  DEFAULT_TEMPLATES,
  mergeDefaultTemplates,
  renderBilingualMessage,
  splitBilingualMessage,
} from "@/lib/templates";
import type {
  AppSettings,
  Customer,
  Reminder,
  RideCareDatabase,
  ServiceRecord,
} from "@/types/ridecare";

const REVIEW_LINK = "https://g.page/r/ridecare/review";

const SETTINGS: AppSettings = {
  id: "default",
  owner_name: "Picklu",
  business_name: "RideCare Motors",
  sender_email: "owner@ridecare.example",
  google_review_link: REVIEW_LINK,
  booking_link: "",
  updated_at: "2026-01-01T00:00:00.000Z",
};

const TEMPLATES = DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: "2026-01-01T00:00:00.000Z" }));
const BASE = { id: "ln-1", customer_id: "c-1", scooty_id: "sc-1", created_at: "2026-01-01T00:00:00.000Z" };
const input = (extra: object = {}) => ({
  company: "Bajaj Finance",
  emi_amount: 3000,
  tenure_months: 12,
  ...extra,
});

test("H. Company rule is the default first EMI: Bajaj 1st, Akasa 5th, strictly after delivery", () => {
  const table: Array<[string, string, string]> = [
    ["Bajaj Finance", "2026-06-10", "2026-07-01"],
    ["Bajaj Finance", "2026-06-01", "2026-07-01"],
    ["Bajaj Finance", "2026-12-31", "2027-01-01"],
    ["Akasa Finance", "2026-06-04", "2026-06-05"],
    ["Akasa Finance", "2026-06-05", "2026-07-05"],
    ["Akasa Finance", "2026-12-20", "2027-01-05"],
  ];
  for (const [company, delivery, expected] of table) {
    assert.equal(defaultFirstEmiDate(company, delivery), expected, `${company} ${delivery}`);
    const loan = buildLoan(BASE, input({ company }), delivery);
    assert.equal(loan.next_emi_date, expected);
    assert.equal(loan.emi_day, Number(expected.slice(8)));
  }
});

test("I. Owner-picked first EMI date overrides the rule and fixes the monthly day", () => {
  const loan = buildLoan(BASE, input({ first_emi_date: "2026-07-18" }), "2026-06-10");
  assert.equal(loan.next_emi_date, "2026-07-18");
  assert.equal(loan.emi_day, 18);
  assert.equal(effectiveEmiDay(loan), 18);
  assert.equal(advanceLoanOneCycle(loan).next_emi_date, "2026-08-18");

  // A date on or before delivery, or a malformed one, falls back to the company rule.
  for (const bad of ["2026-06-10", "2026-05-01", "2026-13-40", "not-a-date", ""]) {
    const fallback = buildLoan(BASE, input({ first_emi_date: bad }), "2026-06-10");
    assert.equal(fallback.next_emi_date, "2026-07-01", `fallback for "${bad}"`);
  }
  // The loan start date is the anchor when given.
  const late = buildLoan(BASE, input({ start_date: "2026-08-01", first_emi_date: "2026-07-18" }), "2026-06-10");
  assert.equal(late.next_emi_date, "2026-09-01");
});

test("J. Month-end EMI days never drift: 31st, 30th, 29th and leap years", () => {
  const jan31 = emiScheduleFrom("2026-01-31", 6);
  assert.deepEqual(jan31, ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30"]);
  assert.equal(emiScheduleFrom("2028-01-31", 2)[1], "2028-02-29", "leap year February");
  assert.deepEqual(emiScheduleFrom("2026-01-30", 3), ["2026-01-30", "2026-02-28", "2026-03-30"]);
  assert.deepEqual(emiScheduleFrom("2028-01-29", 3), ["2028-01-29", "2028-02-29", "2028-03-29"]);
  assert.deepEqual(emiScheduleFrom("2027-01-29", 3), ["2027-01-29", "2027-02-28", "2027-03-29"]);
  assert.deepEqual(emiScheduleFrom("2026-12-31", 3), ["2026-12-31", "2027-01-31", "2027-02-28"]);

  // Rolling the real loan agrees with the preview.
  let loan = buildLoan(BASE, input({ first_emi_date: "2026-08-31", tenure_months: 12 }), "2026-06-10");
  const seen = [loan.next_emi_date];
  for (let i = 0; i < 5; i += 1) {
    loan = advanceLoanOneCycle(loan);
    seen.push(loan.next_emi_date);
  }
  assert.deepEqual(seen, emiScheduleFrom("2026-08-31", 6));
  assert.deepEqual(seen.slice(0, 4), ["2026-08-31", "2026-09-30", "2026-10-31", "2026-11-30"]);
});

test("K. Tenure auto-close and EMI counting follow the chosen date", () => {
  const loan = buildLoan(BASE, input({ first_emi_date: "2026-06-20", tenure_months: 3 }), "2026-06-10");
  assert.deepEqual(emiScheduleFrom(loan.next_emi_date, 3), ["2026-06-20", "2026-07-20", "2026-08-20"]);

  const before = rollLoanWithEvents(loan, "2026-08-20");
  assert.equal(before.loan.status, "active", "the 3rd EMI date itself is not yet past");
  assert.equal(before.loan.emis_paid, 2);

  const after = rollLoanWithEvents(loan, "2026-08-21");
  assert.equal(after.loan.status, "closed");
  assert.equal(after.loan.emis_paid, 3);
  assert.deepEqual(after.events.map((e) => e.emiDate), ["2026-06-20", "2026-07-20", "2026-08-20"]);
  assert.equal(after.events[2].closed, true);
});

test("L. Editing the next EMI date re-bases every later date on its day", () => {
  const loan = buildLoan(BASE, input(), "2026-06-10"); // Bajaj, 1st
  const edited = withNextEmiDate(loan, "2026-08-31");
  assert.equal(edited.emi_day, 31);
  assert.equal(advanceLoanOneCycle(edited).next_emi_date, "2026-09-30");
  assert.equal(advanceLoanOneCycle(advanceLoanOneCycle(edited)).next_emi_date, "2026-10-31");
});

test("M. Older loans without emi_day keep the company rule", () => {
  const legacy = normalizeLoan({
    id: "ln-old",
    company: "Akasa Finance",
    next_emi_date: "2026-06-05",
    tenure_months: 6,
    emi_amount: 2800,
  });
  assert.equal(legacy.emi_day, null);
  assert.equal(effectiveEmiDay(legacy), 5);
  assert.equal(advanceLoanOneCycle(legacy).next_emi_date, "2026-07-05");
  assert.equal(normalizeLoan({ id: "x", emi_day: 31, next_emi_date: "2026-01-31" }).emi_day, 31);
  assert.equal(normalizeLoan({ id: "x", emi_day: 99, next_emi_date: "2026-01-31" }).emi_day, null);
});

function makeDb(over: Partial<RideCareDatabase> = {}): RideCareDatabase {
  const customer: Customer = {
    id: "c-1",
    name: "Subhajit Sen",
    phone: "9830012345",
    email: null,
    address: null,
    notes: "",
    dob: null,
    created_at: "2026-01-01T00:00:00.000Z",
  };
  return {
    customers: [customer],
    scooties: [
      { id: "sc-1", customer_id: "c-1", model: "Honda Activa 6G", delivery_date: "2026-06-10", last_km: 0, created_at: "2026-06-10T00:00:00.000Z" },
    ],
    services: generateScootyServices("sc-1", "2026-06-10"),
    loans: [],
    reminders: [],
    activity: [],
    templates: TEMPLATES,
    settings: SETTINGS,
    ...over,
  };
}

test("N. 3-days-before EMI reminder is computed from the chosen date, once", () => {
  const loan = buildLoan(BASE, input({ first_emi_date: "2026-07-20" }), "2026-06-10");
  const db = makeDb({ loans: [loan] });
  const first = runDailyMaintenance(db, "2026-07-10").db;
  const emi = first.reminders.filter((r) => r.type === "emi_reminder");
  assert.equal(emi.length, 1);
  assert.equal(emi[0].due_date, "2026-07-17");
  assert.match(emi[0].message_text, /20 Jul 2026/);
  const again = runDailyMaintenance(first, "2026-07-10");
  assert.equal(again.result.generatedRemindersCount, 0);

  const monthEnd = buildLoan(BASE, input({ first_emi_date: "2026-08-31" }), "2026-06-10");
  const m = runDailyMaintenance(makeDb({ loans: [monthEnd] }), "2026-08-25").db;
  assert.equal(m.reminders.find((r) => r.type === "emi_reminder")?.due_date, "2026-08-28");
});

function completeService(db: RideCareDatabase, number: number, doneDate: string): RideCareDatabase {
  return {
    ...db,
    services: db.services.map(
      (s): ServiceRecord =>
        s.number === number
          ? { ...s, status: "done", done_date: doneDate, km_at_service: s.km_target }
          : s
    ),
  };
}
const completions = (db: RideCareDatabase) =>
  db.reminders.filter((r) => r.type === "service_completed" || r.type === "service_completed_final");

test("O. Completing service 1 or 2 creates one bilingual thank-you with the next service", () => {
  for (const [n, ordEn, ordBn, nextNo, nextKm] of [
    [1, "1st", "১ম", 2, "1,000"],
    [2, "2nd", "২য়", 3, "1,500"],
  ] as const) {
    const done = completeService(makeDb(), n, "2026-07-10");
    const next = done.services.find((s) => s.number === nextNo)!;
    const db = runDailyMaintenance(done, "2026-07-10").db;
    const found = completions(db);
    assert.equal(found.length, 1);
    const r = found[0];
    assert.equal(r.type, "service_completed");
    assert.equal(r.due_date, "2026-07-10", "due the same day");
    assert.equal(r.status, "pending");
    assert.equal(r.ref_id, done.services.find((s) => s.number === n)!.id);
    const { en, bn } = splitBilingualMessage(r.message_text);
    assert.match(en, new RegExp(`Subhajit Sen`));
    assert.match(en, new RegExp(`${ordEn} free service`));
    assert.match(en, new RegExp(`#${nextNo}`));
    assert.match(en, new RegExp(`${nextKm} km`));
    assert.ok(en.includes(next.due_date.slice(0, 4)), "mentions the next due date");
    assert.ok(en.includes(REVIEW_LINK));
    assert.ok(bn.includes(ordBn) && bn.includes(`#${nextNo}`) && bn.includes("ফ্রি সার্ভিস"));
    assert.ok(bn.includes(REVIEW_LINK));
    assert.ok(r.message_text.indexOf("বাংলা:") > r.message_text.indexOf("Thank you"), "English first");
  }
});

test("P. The last free service says all free services are completed and names no next service", () => {
  const db = runDailyMaintenance(completeService(completeService(completeService(makeDb(), 1, "2026-07-10"), 2, "2026-08-10"), 3, "2026-09-10"), "2026-09-10").db;
  const last = db.reminders.find((r) => r.type === "service_completed_final");
  assert.ok(last, "final completion message exists");
  assert.equal(last.due_date, "2026-09-10");
  const { en, bn } = splitBilingualMessage(last.message_text);
  assert.match(en, /3rd free service/);
  assert.match(en, /all your free services are now completed/);
  assert.doesNotMatch(en, /next free service/i);
  assert.ok(bn.includes("৩য়") && bn.includes("সম্পূর্ণ"));
  assert.doesNotMatch(last.message_text, /\{[a-z_]+\}/, "no unfilled placeholders");
});

test("Q. Without a Google review link the review line is dropped cleanly", () => {
  const settings = { ...SETTINGS, google_review_link: "" };
  for (const type of ["service_completed", "service_completed_final"] as const) {
    const text = renderBilingualMessage(TEMPLATES, type, {
      customer_name: "Ritu Das",
      model: "Activa",
      service_number: 1,
      next_service_number: 2,
      next_km_target: 1000,
      next_due_date: "2026-08-10",
      settings,
    });
    assert.doesNotMatch(text, /Google|গুগল|\{|\}/);
    assert.doesNotMatch(text, /:\s*$/);
    assert.match(text, /Ritu Das/);
    assert.ok(text.includes("বাংলা:"));
  }
});

test("R. Undo and redo never duplicate the completion message", () => {
  const done = completeService(makeDb(), 1, "2026-07-10");
  let db = runDailyMaintenance(done, "2026-07-10").db;
  assert.equal(completions(db).length, 1);

  db = runDailyMaintenance(db, "2026-07-10").db;
  assert.equal(completions(db).length, 1, "idempotent");

  // Undo: the unsent message no longer applies and goes away.
  const undone = { ...db, services: db.services.map((s) => (s.number === 1 ? { ...s, status: "pending" as const, done_date: null, km_at_service: null } : s)) };
  db = runDailyMaintenance(undone, "2026-07-10").db;
  assert.equal(completions(db).length, 0);

  // Redo on the same day: exactly one again.
  db = runDailyMaintenance(completeService(db, 1, "2026-07-10"), "2026-07-10").db;
  assert.equal(completions(db).length, 1);

  // Mark it sent, undo and redo: the sent card stays and no second one appears.
  db = { ...db, reminders: db.reminders.map((r): Reminder => (completions(db).some((c) => c.id === r.id) ? { ...r, status: "sent", channel: "whatsapp", sent_at: "2026-07-10T05:00:00.000Z" } : r)) };
  const undone2 = { ...db, services: db.services.map((s) => (s.number === 1 ? { ...s, status: "pending" as const, done_date: null, km_at_service: null } : s)) };
  db = runDailyMaintenance(undone2, "2026-07-10").db;
  assert.equal(completions(db).length, 1, "sent history is kept");
  db = runDailyMaintenance(completeService(db, 1, "2026-07-10"), "2026-07-10").db;
  assert.equal(completions(db).length, 1);
  assert.equal(completions(db)[0].status, "sent");

  // Redo on a different day replaces an unsent message instead of stacking.
  const fresh = runDailyMaintenance(completeService(makeDb(), 1, "2026-07-10"), "2026-07-10").db;
  const undone3 = { ...fresh, services: fresh.services.map((s) => (s.number === 1 ? { ...s, status: "pending" as const, done_date: null, km_at_service: null } : s)) };
  const redoDay2 = runDailyMaintenance(completeService(runDailyMaintenance(undone3, "2026-07-11").db, 1, "2026-07-11"), "2026-07-11").db;
  assert.equal(completions(redoDay2).length, 1);
  assert.equal(completions(redoDay2)[0].due_date, "2026-07-11");
});

test("S. Completion message uses an edited template and old completions are not resurrected", () => {
  const custom = TEMPLATES.map((t) =>
    t.type === "service_completed" ? { ...t, text_en: "Custom {service_ordinal} thanks {customer_name}", text_bn: "কাস্টম {customer_name}" } : t
  );
  const db = runDailyMaintenance(completeService(makeDb({ templates: custom }), 1, "2026-07-10"), "2026-07-10").db;
  assert.match(completions(db)[0].message_text, /^Custom 1st thanks Subhajit Sen/);
  assert.match(completions(db)[0].message_text, /কাস্টম Subhajit Sen/);

  const old = runDailyMaintenance(completeService(makeDb(), 1, "2026-05-01"), "2026-07-10").db;
  assert.equal(completions(old).length, 0, "a completion older than the catch-up window is not messaged");
});

test("T. Paid (post-void) services get no free-service thank-you; stored templates gain the new ones", () => {
  const base = makeDb();
  const paid = { ...base, services: base.services.map((s): ServiceRecord => (s.number === 1 ? { ...s, status: "paid", done_date: "2026-07-10", charge: 100 } : s)) };
  assert.equal(completions(runDailyMaintenance(paid, "2026-07-10").db).length, 0);

  const stored = TEMPLATES.filter((t) => !t.type.startsWith("service_completed")).map((t) =>
    t.type === "birthday_wish" ? { ...t, text_en: "My edited birthday text" } : t
  );
  const merged = mergeDefaultTemplates(stored, "2026-07-10T00:00:00.000Z");
  assert.equal(merged.find((t) => t.type === "birthday_wish")?.text_en, "My edited birthday text");
  assert.ok(merged.some((t) => t.type === "service_completed"));
  assert.ok(merged.some((t) => t.type === "service_completed_final"));
  assert.equal(mergeDefaultTemplates(merged, "x"), merged, "nothing to add the second time");
});
