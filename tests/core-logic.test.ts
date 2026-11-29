import test from "node:test";
import assert from "node:assert/strict";

import {
  computeServiceState,
  generateScootyServices,
  getGraceEndDate,
  runDailyMaintenance,
  VOID_SERVICE_CHARGE,
} from "@/lib/schedule";
import { applyOdometer } from "@/lib/activity";
import {
  advanceLoanOneCycle,
  buildLoan,
  emiNumber,
  rollLoanWithEvents,
} from "@/lib/loan";
import {
  buildCombinedMessage,
  DEFAULT_TEMPLATES,
  joinBilingualMessage,
  renderBilingualMessage,
  splitBilingualMessage,
} from "@/lib/templates";
import {
  addDays,
  addMonthsSafe,
  dateInIndia,
  daysBetween,
  normalizeIndianPhone,
} from "@/lib/utils";
import type {
  AppSettings,
  Customer,
  Loan,
  MessageTemplate,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";

const BASE_SETTINGS: AppSettings = {
  id: "default",
  owner_name: "Picklu",
  business_name: "RideCare Motors",
  sender_email: "owner@ridecare.example",
  google_review_link: "",
  booking_link: "",
  updated_at: "2026-01-01T00:00:00.000Z",
};

const TEMPLATES: MessageTemplate[] = DEFAULT_TEMPLATES.map((t) => ({
  ...t,
  updated_at: "2026-01-01T00:00:00.000Z",
}));

function makeEmptyDb(overrides?: Partial<RideCareDatabase>): RideCareDatabase {
  return {
    customers: [],
    scooties: [],
    services: [],
    loans: [],
    reminders: [],
    activity: [],
    templates: TEMPLATES,
    settings: BASE_SETTINGS,
    ...overrides,
  };
}

function makeCustomer(overrides: Partial<Customer> & { id: string }): Customer {
  return {
    name: "Subhajit Sen",
    phone: "9830012345",
    email: null,
    address: null,
    notes: "",
    dob: null,
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeScooty(overrides: Partial<Scooty> & { id: string; customer_id: string }): Scooty {
  return {
    model: "Honda Activa 6G",
    delivery_date: "2026-06-01",
    last_km: 0,
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

test("1. Month-end and leap-year date math (addMonthsSafe)", () => {
  const cases: Array<[string, number, string]> = [
    ["2026-01-31", 1, "2026-02-28"],
    ["2026-01-31", 2, "2026-03-31"],
    ["2026-01-31", 3, "2026-04-30"],
    ["2024-01-31", 1, "2024-02-29"], // leap year
    ["2026-03-31", 1, "2026-04-30"],
    ["2026-05-31", 1, "2026-06-30"],
    ["2026-12-31", 1, "2027-01-31"],
    ["2026-06-15", 3, "2026-09-15"],
  ];

  for (const [start, months, expected] of cases) {
    assert.equal(
      addMonthsSafe(start, months),
      expected,
      `${start} + ${months}m should be ${expected}`
    );
  }
});

test("2. Free-service generation: 1/2/3 months and 500/1000/1500 km", () => {
  const services = generateScootyServices("sc-1", "2026-01-31");
  assert.equal(services.length, 3);
  assert.deepEqual(
    services.map((s) => ({ n: s.number, due: s.due_date, km: s.km_target, status: s.status })),
    [
      { n: 1, due: "2026-02-28", km: 500, status: "pending" },
      { n: 2, due: "2026-03-31", km: 1000, status: "pending" },
      { n: 3, due: "2026-04-30", km: 1500, status: "pending" },
    ]
  );
});

test("3. 10-day grace and Rs 100 void boundary table", () => {
  const svc: ServiceRecord = {
    id: "sv-1",
    scooty_id: "sc-1",
    number: 1,
    due_date: "2026-06-01",
    km_target: 500,
    status: "pending",
    done_date: null,
    km_at_service: null,
    charge: 0,
    created_at: "2026-05-01T00:00:00.000Z",
  };

  assert.equal(getGraceEndDate(svc.due_date), "2026-06-11");

  const cases: Array<{
    today: string;
    expectedStatus: ReturnType<typeof computeServiceState>["effectiveStatus"];
    expectedCharge: number;
    expectedDaysLeft: number;
  }> = [
    { today: "2026-05-31", expectedStatus: "upcoming", expectedCharge: 0, expectedDaysLeft: 10 },
    { today: "2026-06-01", expectedStatus: "due_today", expectedCharge: 0, expectedDaysLeft: 10 },
    { today: "2026-06-02", expectedStatus: "grace", expectedCharge: 0, expectedDaysLeft: 9 },
    { today: "2026-06-11", expectedStatus: "grace", expectedCharge: 0, expectedDaysLeft: 0 }, // day 10: still free
    { today: "2026-06-12", expectedStatus: "void", expectedCharge: 100, expectedDaysLeft: 0 }, // day 11: void Rs 100
  ];

  for (const row of cases) {
    const state = computeServiceState(svc, row.today);
    assert.equal(state.effectiveStatus, row.expectedStatus, `today=${row.today}`);
    assert.equal(state.applicableCharge, row.expectedCharge, `today=${row.today}`);
    assert.equal(state.graceDaysLeft, row.expectedDaysLeft, `today=${row.today}`);
  }

  // Maintenance keeps pending on day 10 and voids with Rs 100 on day 11
  const dbDay10 = makeEmptyDb({ services: [svc] });
  const r10 = runDailyMaintenance(dbDay10, "2026-06-11");
  assert.equal(r10.result.voidedServicesCount, 0);
  assert.equal(r10.db.services[0].status, "pending");

  const r11 = runDailyMaintenance(r10.db, "2026-06-12");
  assert.equal(r11.result.voidedServicesCount, 1);
  assert.equal(r11.db.services[0].status, "void");
  assert.equal(r11.db.services[0].charge, VOID_SERVICE_CHARGE);
});

test("4. Odometer pulls ONLY next pending service, supports downward typo revert, and sequential pull after #1 done", () => {
  const customer = makeCustomer({ id: "c-1" });
  const scooty = makeScooty({ id: "sc-1", customer_id: "c-1", delivery_date: "2026-06-01" });
  const services = generateScootyServices("sc-1", "2026-06-01");
  let db = makeEmptyDb({ customers: [customer], scooties: [scooty], services });

  // Jump straight to 1,250 km on 2026-06-10: ONLY #1 (500 km) should be pulled, #2 & #3 stay on month dates
  const upd1 = applyOdometer(db, "sc-1", 1250, "2026-06-10");
  assert.ok(upd1);
  assert.equal(upd1.dueNow.length, 1);
  assert.equal(upd1.dueNow[0].number, 1);
  assert.equal(upd1.dueNow[0].due_date, "2026-06-10");
  assert.equal(upd1.dueNow[0].km_triggered, true);
  assert.equal(upd1.db.services.find((s) => s.number === 2)?.due_date, "2026-08-01");
  assert.equal(upd1.db.services.find((s) => s.number === 3)?.due_date, "2026-09-01");

  // Downward typo to 300 km reverts #1 back to month date
  const updRevert = applyOdometer(upd1.db, "sc-1", 300, "2026-06-10");
  assert.ok(updRevert);
  assert.equal(updRevert.reverted.length, 1);
  assert.equal(updRevert.db.services.find((s) => s.number === 1)?.due_date, "2026-07-01");
  assert.equal(updRevert.db.services.find((s) => s.number === 1)?.km_triggered, false);

  // Back to 1,250 km -> pulls #1 again, then run maintenance
  const upd2 = applyOdometer(updRevert.db, "sc-1", 1250, "2026-06-10")!;
  db = runDailyMaintenance(upd2.db, "2026-06-10").db;
  // km_triggered service #1 must NOT generate service_reminder_7d
  assert.equal(
    db.reminders.some((r) => r.ref_id === services[0].id && r.type === "service_reminder_7d"),
    false
  );

  // Now complete service #1 on 2026-06-11; because last_km is 1,250 (>= 1000), maintenance must pull #2!
  const svc1Done: ServiceRecord = {
    ...db.services.find((s) => s.number === 1)!,
    status: "done",
    done_date: "2026-06-11",
    km_at_service: 1250,
    charge: 0,
  };
  const afterDoneCandidate: RideCareDatabase = {
    ...db,
    services: db.services.map((s) => (s.number === 1 ? svc1Done : s)),
  };
  const maintAfterDone = runDailyMaintenance(afterDoneCandidate, "2026-06-11");
  assert.equal(maintAfterDone.result.pulledServices.length, 1);
  assert.equal(maintAfterDone.result.pulledServices[0].id, services[1].id);
  const pulledSvc2 = maintAfterDone.db.services.find((s) => s.number === 2)!;
  assert.equal(pulledSvc2.due_date, "2026-06-11");
  assert.equal(pulledSvc2.km_triggered, true);
  // #3 (1500 km) stays untouched
  assert.equal(maintAfterDone.db.services.find((s) => s.number === 3)?.due_date, "2026-09-01");

  // Running maintenance a second time on same day produces ZERO duplicates
  const maintRepeat = runDailyMaintenance(maintAfterDone.db, "2026-06-11");
  assert.equal(maintRepeat.result.pulledServices.length, 0);
  assert.equal(maintRepeat.result.addedActivity.length, 0);
  assert.equal(maintRepeat.result.generatedRemindersCount, 0);
});

test("5. Retroactive service completion inside grace vs after grace & undo", () => {
  const voidedSvc: ServiceRecord = {
    id: "sv-retro",
    scooty_id: "sc-1",
    number: 1,
    due_date: "2026-06-01", // grace ends 2026-06-11
    km_target: 500,
    status: "void",
    done_date: null,
    km_at_service: null,
    charge: 100,
    created_at: "2026-05-01T00:00:00.000Z",
  };

  // Retroactively done on day 10 of grace -> free ("grace" -> done, Rs 0)
  const insideGrace = computeServiceState(voidedSvc, "2026-06-11", { ignoreVoidStatus: true });
  assert.equal(insideGrace.effectiveStatus, "grace");
  assert.equal(insideGrace.applicableCharge, 0);

  // Done on day 11 -> paid ("void" -> paid, Rs 100)
  const afterGrace = computeServiceState(voidedSvc, "2026-06-12", { ignoreVoidStatus: true });
  assert.equal(afterGrace.effectiveStatus, "void");
  assert.equal(afterGrace.applicableCharge, 100);

  // Undo check: reopening on 2026-06-15 reverts to void (Rs 100); reopening on 2026-06-09 reverts to pending (Rs 0)
  const resetAfterGrace = computeServiceState(
    { ...voidedSvc, status: "pending" },
    "2026-06-15"
  );
  assert.equal(resetAfterGrace.effectiveStatus, "void");
  assert.equal(resetAfterGrace.applicableCharge, 100);

  const resetInGrace = computeServiceState(
    { ...voidedSvc, status: "pending" },
    "2026-06-09"
  );
  assert.equal(resetInGrace.effectiveStatus, "grace");
  assert.equal(resetInGrace.applicableCharge, 0);
});

test("6. Loan rules: Bajaj 1st, Akasa 5th, first EMI strictly after delivery, tenure auto-close, 3d reminder clamp", () => {
  const cases: Array<{
    company: "Bajaj Finance" | "Akasa Finance";
    deliveryDate: string;
    expectedFirstEmi: string;
  }> = [
    { company: "Bajaj Finance", deliveryDate: "2026-06-15", expectedFirstEmi: "2026-07-01" },
    { company: "Bajaj Finance", deliveryDate: "2026-07-01", expectedFirstEmi: "2026-08-01" }, // same day rolls next month
    { company: "Bajaj Finance", deliveryDate: "2026-12-20", expectedFirstEmi: "2027-01-01" },
    { company: "Akasa Finance", deliveryDate: "2026-06-04", expectedFirstEmi: "2026-06-05" },
    { company: "Akasa Finance", deliveryDate: "2026-06-05", expectedFirstEmi: "2026-07-05" }, // same day rolls next month
    { company: "Akasa Finance", deliveryDate: "2026-01-31", expectedFirstEmi: "2026-02-05" },
  ];

  for (const row of cases) {
    const loan = buildLoan(
      {
        id: "ln-case",
        customer_id: "c-1",
        scooty_id: "sc-1",
        created_at: "2026-01-01T00:00:00.000Z",
      },
      { company: row.company, emi_amount: 3200, tenure_months: 12 },
      row.deliveryDate
    );
    assert.equal(
      loan.next_emi_date,
      row.expectedFirstEmi,
      `${row.company} on ${row.deliveryDate}`
    );
    assert.equal(loan.status, "active");
    assert.equal(emiNumber(loan), 1);
  }

  // Reminder clamping: Akasa delivered 2026-06-04 -> EMI 2026-06-05 -> 3 days before is 2026-06-02 (< delivery) -> clamped to 2026-06-04
  const customer = makeCustomer({ id: "c-loan" });
  const scooty = makeScooty({ id: "sc-loan", customer_id: "c-loan", delivery_date: "2026-06-04" });
  const clampedLoan = buildLoan(
    { id: "ln-1", customer_id: "c-loan", scooty_id: "sc-loan", created_at: "2026-06-04T00:00:00.000Z" },
    { company: "Akasa Finance", emi_amount: 3500, tenure_months: 2 },
    "2026-06-04"
  );
  const m1 = runDailyMaintenance(
    makeEmptyDb({ customers: [customer], scooties: [scooty], loans: [clampedLoan] }),
    "2026-06-04"
  );
  const emiReminders = m1.db.reminders.filter((r) => r.type === "emi_reminder");
  assert.equal(emiReminders.length, 1);
  assert.equal(emiReminders[0].due_date, "2026-06-04");

  // Roll forward past 1st EMI (today = 2026-06-06) -> emis_paid becomes 1, next_emi_date = 2026-07-05, old pending reminder removed
  const m2 = runDailyMaintenance(m1.db, "2026-06-06");
  assert.equal(m2.result.rolledLoansCount, 1);
  assert.equal(m2.db.loans[0].emis_paid, 1);
  assert.equal(m2.db.loans[0].next_emi_date, "2026-07-05");
  assert.equal(m2.db.loans[0].status, "active");
  const emiRemAfterRoll = m2.db.reminders.filter((r) => r.type === "emi_reminder");
  assert.equal(emiRemAfterRoll.length, 1);
  assert.equal(emiRemAfterRoll[0].due_date, "2026-07-02"); // 3 days before 2026-07-05

  // Early payment on final EMI (2 of 2) closes loan and removes pending reminder
  const advanced = advanceLoanOneCycle(m2.db.loans[0]);
  assert.equal(advanced.emis_paid, 2);
  assert.equal(advanced.status, "closed");

  const m3 = runDailyMaintenance(
    { ...m2.db, loans: [advanced] },
    "2026-06-20"
  );
  assert.equal(m3.db.reminders.filter((r) => r.type === "emi_reminder").length, 0);

  // Multi-month catchup roll-forward closes a 3-month loan automatically
  const shortLoan: Loan = {
    id: "ln-short",
    customer_id: "c-loan",
    scooty_id: "sc-loan",
    company: "Bajaj Finance",
    emi_amount: 4000,
    tenure_months: 3,
    emis_paid: 0,
    next_emi_date: "2026-01-01",
    status: "active",
    created_at: "2025-12-15T00:00:00.000Z",
  };
  const rolled = rollLoanWithEvents(shortLoan, "2026-04-10");
  assert.equal(rolled.events.length, 3);
  assert.equal(rolled.loan.emis_paid, 3);
  assert.equal(rolled.loan.status, "closed");
  assert.equal(rolled.events[2].closed, true);
});

test("7. Every template renders English + Bengali cleanly with or without optional links", () => {
  const linkCombos: Array<{ name: string; settings: AppSettings }> = [
    { name: "no links", settings: BASE_SETTINGS },
    {
      name: "placeholder links",
      settings: {
        ...BASE_SETTINGS,
        google_review_link: "https://g.page/r/ridecare-motors/review",
        booking_link: "https://example.com/book",
      },
    },
    {
      name: "real links",
      settings: {
        ...BASE_SETTINGS,
        google_review_link: "https://g.page/r/real-showroom/review",
        booking_link: "https://ridecare.in/book",
      },
    },
  ];

  for (const combo of linkCombos) {
    for (const tpl of TEMPLATES) {
      const rendered = renderBilingualMessage(TEMPLATES, tpl.type, {
        customer_name: "Ananya Roy",
        model: "TVS Jupiter",
        service_number: 1,
        km_target: 500,
        due_date: "2026-07-01",
        grace_end_date: "2026-07-11",
        emi_date: "2026-07-05",
        company: "Akasa Finance",
        emi_amount: 3250,
        emi_no: 2,
        tenure: 12,
        settings: combo.settings,
      });

      const { en, bn } = splitBilingualMessage(rendered);
      assert.ok(en.length > 10, `${tpl.type} (${combo.name}) English must be non-empty`);
      assert.ok(bn.length > 10, `${tpl.type} (${combo.name}) Bengali must be non-empty`);
      assert.equal(/\{\w+\}/.test(rendered), false, `${tpl.type} (${combo.name}) unresolved token`);
      assert.equal(rendered.includes("undefined"), false, `${tpl.type} (${combo.name}) has undefined`);
      assert.equal(/:\s*$/m.test(en), false, `${tpl.type} (${combo.name}) EN ends with dangling colon`);
      assert.equal(/:\s*$/m.test(bn), false, `${tpl.type} (${combo.name}) BN ends with dangling colon`);
    }
  }

  const joined = joinBilingualMessage("Hello!", "নমস্কার!");
  assert.deepEqual(splitBilingualMessage(joined), { en: "Hello!", bn: "নমস্কার!" });

  const combined = buildCombinedMessage("Ananya Roy", "RideCare Motors", [
    renderBilingualMessage(TEMPLATES, "delivery_thanks", {
      customer_name: "Ananya Roy",
      model: "TVS Jupiter",
      settings: BASE_SETTINGS,
    }),
    renderBilingualMessage(TEMPLATES, "emi_reminder", {
      customer_name: "Ananya Roy",
      model: "TVS Jupiter",
      company: "Akasa Finance",
      emi_amount: 3250,
      emi_no: 1,
      tenure: 12,
      emi_date: "2026-07-05",
      settings: BASE_SETTINGS,
    }),
  ]);
  const splitCombined = splitBilingualMessage(combined);
  assert.ok(splitCombined.en.includes("2 updates"));
  assert.ok(splitCombined.bn.includes("২টি বার্তা"));
});

test("8. IST vs UTC boundary, phone normalization, leap birthday, and New Year birthday catchup", () => {
  // IST is UTC+05:30: 18:29:59Z -> 23:59:59 IST (same day); 18:30:00Z -> 00:00:00 IST (next day)
  assert.equal(dateInIndia("2026-06-15T18:29:59.999Z"), "2026-06-15");
  assert.equal(dateInIndia("2026-06-15T18:30:00.000Z"), "2026-06-16");
  assert.equal(daysBetween("2026-02-28", "2026-03-01"), 1);
  assert.equal(daysBetween("2024-02-28", "2024-03-01"), 2);

  const phoneCases: Array<[string, string]> = [
    ["9830012345", "919830012345"],
    ["+91 98300-12345", "919830012345"],
    ["09830012345", "919830012345"],
    ["00919830012345", "919830012345"],
  ];
  for (const [raw, normalized] of phoneCases) {
    assert.equal(normalizeIndianPhone(raw), normalized);
  }

  // Leap-day birthday clamps to Feb 28 in non-leap year, Feb 29 in leap year
  const leapCust = makeCustomer({ id: "c-leap", dob: "1996-02-29" });
  const nonLeapMaint = runDailyMaintenance(
    makeEmptyDb({ customers: [leapCust] }),
    "2026-02-25"
  );
  assert.equal(
    nonLeapMaint.db.reminders.find((r) => r.type === "birthday_wish")?.due_date,
    "2026-02-28"
  );

  const leapMaint = runDailyMaintenance(
    makeEmptyDb({ customers: [leapCust] }),
    "2028-02-25"
  );
  assert.equal(
    leapMaint.db.reminders.find((r) => r.type === "birthday_wish")?.due_date,
    "2028-02-29"
  );

  // New Year boundary catch-up: today = 2027-01-03, dob = 1995-12-30 (4 days ago, inside 7d catchup)
  const decCust = makeCustomer({ id: "c-dec", dob: "1995-12-30" });
  const nyMaint = runDailyMaintenance(
    makeEmptyDb({ customers: [decCust] }),
    "2027-01-03"
  );
  assert.equal(
    nyMaint.db.reminders.find((r) => r.type === "birthday_wish")?.due_date,
    "2026-12-30"
  );
});

test("9. Daily maintenance idempotency: running twice produces zero duplicates or mutations", () => {
  const c1 = makeCustomer({ id: "c-1", dob: "1995-06-14" });
  const c2 = makeCustomer({ id: "c-2", name: "Ritu Das", phone: "9830099999" });
  const s1 = makeScooty({ id: "sc-1", customer_id: "c-1", delivery_date: "2026-06-10", last_km: 1200 });
  const s2 = makeScooty({ id: "sc-2", customer_id: "c-2", delivery_date: "2026-04-01" });

  const sv1 = generateScootyServices("sc-1", "2026-06-10");
  sv1[0] = { ...sv1[0], status: "done", done_date: "2026-06-14", km_at_service: 1200 };
  const sv2 = generateScootyServices("sc-2", "2026-04-01"); // sv2[0] (2026-05-01) is past grace on 2026-06-15 -> void

  const loan1 = buildLoan(
    { id: "ln-1", customer_id: "c-1", scooty_id: "sc-1", created_at: "2026-06-10T00:00:00.000Z" },
    { company: "Bajaj Finance", emi_amount: 3100, tenure_months: 12 },
    "2026-06-10"
  );
  const loan2: Loan = {
    id: "ln-2",
    customer_id: "c-2",
    scooty_id: "sc-2",
    company: "Akasa Finance",
    emi_amount: 2800,
    tenure_months: 6,
    emis_paid: 1,
    next_emi_date: "2026-06-05", // past today (2026-06-15) -> rolls forward
    status: "active",
    created_at: "2026-04-01T00:00:00.000Z",
  };

  const initialDb = makeEmptyDb({
    customers: [c1, c2],
    scooties: [s1, s2],
    services: [...sv1, ...sv2],
    loans: [loan1, loan2],
  });

  const firstRun = runDailyMaintenance(initialDb, "2026-06-15");
  assert.ok(firstRun.result.generatedRemindersCount > 0);
  assert.ok(firstRun.result.voidedServicesCount > 0);
  assert.ok(firstRun.result.rolledLoansCount > 0);
  assert.ok(firstRun.result.pulledServices.length > 0);

  const secondRun = runDailyMaintenance(firstRun.db, "2026-06-15");
  assert.equal(secondRun.result.voidedServicesCount, 0);
  assert.equal(secondRun.result.pulledServices.length, 0);
  assert.equal(secondRun.result.rolledLoansCount, 0);
  assert.equal(secondRun.result.generatedRemindersCount, 0);
  assert.equal(secondRun.result.removedReminderIds.length, 0);
  assert.equal(secondRun.result.addedActivity.length, 0);
  assert.equal(secondRun.db.reminders.length, firstRun.db.reminders.length);
  assert.equal(secondRun.db.activity.length, firstRun.db.activity.length);
});

test("10. Fixing mistyped delivery_date forward restores voided non-km services and drops stale void reminder", () => {
  const customer = makeCustomer({ id: "c-fix" });
  const scooty = makeScooty({ id: "sc-fix", customer_id: "c-fix", delivery_date: "2026-01-01" });
  const svcs = generateScootyServices("sc-fix", "2026-01-01");
  const today = "2026-06-15";

  // Initial maintenance voids all 3 services (due Feb 1, Mar 1, Apr 1)
  const voided = runDailyMaintenance(
    makeEmptyDb({ customers: [customer], scooties: [scooty], services: svcs }),
    today
  );
  assert.equal(voided.db.services.every((s) => s.status === "void"), true);

  // Add a pending stale service_void reminder from 2026-04-12 (in the past) to verify it gets dropped
  const svc3 = voided.db.services[2];
  const staleVoidRem = {
    id: "rem-stale-void",
    customer_id: customer.id,
    type: "service_void" as const,
    ref_id: svc3.id,
    due_date: addDays(getGraceEndDate(svc3.due_date), 1),
    status: "pending" as const,
    channel: null,
    sent_at: null,
    opened_at: null,
    opened_channel: null,
    message_text: "stale",
    created_at: "2026-04-12T00:00:00.000Z",
  };

  // Now simulate fixing delivery_date forward to 2026-06-10
  const fixedDeliveryDate = "2026-06-10";
  const updatedServices = voided.db.services.map((svc) => {
    if (svc.km_triggered || (svc.status !== "pending" && svc.status !== "void")) return svc;
    const nextDue = addMonthsSafe(fixedDeliveryDate, svc.number);
    const withinGrace = today <= getGraceEndDate(nextDue);
    return {
      ...svc,
      due_date: nextDue,
      status: withinGrace ? ("pending" as const) : svc.status,
      charge: withinGrace ? 0 : svc.charge,
    };
  });

  const fixedRun = runDailyMaintenance(
    {
      ...voided.db,
      scooties: [{ ...scooty, delivery_date: fixedDeliveryDate }],
      services: updatedServices,
      reminders: [staleVoidRem, ...voided.db.reminders],
    },
    today
  );

  assert.equal(fixedRun.db.services.every((s) => s.status === "pending" && s.charge === 0), true);
  assert.equal(
    fixedRun.db.reminders.some((r) => r.id === "rem-stale-void"),
    false,
    "Old void reminder should be dropped when delivery_date moves forward"
  );
});
