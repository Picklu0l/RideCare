import type {
  ActivityEntry,
  Loan,
  Reminder,
  ReminderType,
  RideCareDatabase,
  ServiceRecord,
} from "@/types/ridecare";
import { renderBilingualMessage } from "@/lib/templates";
import {
  addDays,
  addMonthsSafe,
  daysBetween,
  deterministicUuid,
  generateUuid,
  toISODate,
} from "@/lib/utils";
import { emiNumber, formatRupees, rollLoanWithEvents } from "@/lib/loan";
import { EMI_REMINDER_DAYS_BEFORE } from "@/lib/config";
import { makeActivity } from "@/lib/activity-entry";

const SERVICE_GRACE_DAYS = 10;
export const VOID_SERVICE_CHARGE = 100;

export function getGraceEndDate(dueDate: string): string {
  return addDays(dueDate, SERVICE_GRACE_DAYS);
}

export interface ComputedServiceState {
  effectiveStatus: "upcoming" | "due_today" | "grace" | "void" | "done" | "paid";
  graceEndDate: string;
  daysUntilDue: number;
  daysIntoGrace: number;
  graceDaysLeft: number;
  applicableCharge: number;
}

export function computeServiceState(
  service: ServiceRecord,
  today: string,
  opts?: { ignoreVoidStatus?: boolean }
): ComputedServiceState {
  const graceEndDate = getGraceEndDate(service.due_date);
  const daysUntilDue = daysBetween(today, service.due_date);
  const daysOverdue = -daysUntilDue; // positive when today > due_date

  if (service.status === "done") {
    return {
      effectiveStatus: "done",
      graceEndDate,
      daysUntilDue,
      daysIntoGrace: 0,
      graceDaysLeft: 0,
      applicableCharge: 0,
    };
  }

  if (service.status === "paid") {
    return {
      effectiveStatus: "paid",
      graceEndDate,
      daysUntilDue,
      daysIntoGrace: 0,
      graceDaysLeft: 0,
      applicableCharge: service.charge || VOID_SERVICE_CHARGE,
    };
  }

  if ((!opts?.ignoreVoidStatus && service.status === "void") || today > graceEndDate) {
    return {
      effectiveStatus: "void",
      graceEndDate,
      daysUntilDue,
      daysIntoGrace: Math.max(0, daysOverdue),
      graceDaysLeft: 0,
      applicableCharge: VOID_SERVICE_CHARGE,
    };
  }

  if (daysUntilDue === 0) {
    return {
      effectiveStatus: "due_today",
      graceEndDate,
      daysUntilDue: 0,
      daysIntoGrace: 0,
      graceDaysLeft: SERVICE_GRACE_DAYS,
      applicableCharge: 0,
    };
  }

  if (daysOverdue > 0 && today <= graceEndDate) {
    return {
      effectiveStatus: "grace",
      graceEndDate,
      daysUntilDue,
      daysIntoGrace: daysOverdue,
      graceDaysLeft: SERVICE_GRACE_DAYS - daysOverdue,
      applicableCharge: 0,
    };
  }

  return {
    effectiveStatus: "upcoming",
    graceEndDate,
    daysUntilDue,
    daysIntoGrace: 0,
    graceDaysLeft: SERVICE_GRACE_DAYS,
    applicableCharge: 0,
  };
}

export function generateScootyServices(scootyId: string, deliveryDate: string): ServiceRecord[] {
  const specs: Array<{ number: 1 | 2 | 3; km: 500 | 1000 | 1500 }> = [
    { number: 1, km: 500 },
    { number: 2, km: 1000 },
    { number: 3, km: 1500 },
  ];

  const now = new Date().toISOString();
  return specs.map((spec) => ({
    id: generateUuid(),
    scooty_id: scootyId,
    number: spec.number,
    due_date: addMonthsSafe(deliveryDate, spec.number),
    km_target: spec.km,
    status: "pending",
    done_date: null,
    km_at_service: null,
    charge: 0,
    created_at: now,
  }));
}

const REMINDER_CATCHUP_DAYS = 7;
const GOOGLE_REVIEW_AFTER_DELIVERY_DAYS = 3;
const BIRTHDAY_LOOKAHEAD_DAYS = 30;

interface ExpectedReminder {
  customerId: string;
  type: ReminderType;
  refId: string;
  dueDate: string;
  ctx: {
    model?: string;
    service_number?: number;
    km_target?: number;
    due_date?: string;
    grace_end_date?: string;
    emi_date?: string;
    company?: string;
    emi_amount?: number;
    emi_no?: number;
    tenure?: number;
    next_service_number?: number;
    next_km_target?: number;
    next_due_date?: string;
  };
}

const SERVICE_COMPLETED_TYPES: ReminderType[] = ["service_completed", "service_completed_final"];

export const CARE_ADVICE_DELAY_DAYS = 3;
export const CARE_CHECKUP_INTERVAL_MONTHS = 4;
const CARE_CHECKUP_MAX_CYCLES = 30;
const CARE_CHECKUP_MIN_GAP_DAYS = 60;
const CARE_TYPES: ReminderType[] = ["free_services_complete", "care_checkup_reminder"];

/** Date the last of the 3 free services was completed, or null until all 3 are done (paid/void do not count). */
export function allFreeServicesDoneOn(services: ServiceRecord[], scootyId: string): string | null {
  const mine = services.filter((s) => s.scooty_id === scootyId);
  const done = [1, 2, 3].map((n) => mine.find((s) => s.number === n));
  if (done.some((s) => !s || s.status !== "done" || !s.done_date)) return null;
  return done.map((s) => s!.done_date as string).sort().at(-1) ?? null;
}

/** Check-up dates: every 4 months counted from the last free service (k = 1, 2, 3 ...). */
export function careCheckupDates(lastDoneDate: string): string[] {
  return Array.from({ length: CARE_CHECKUP_MAX_CYCLES }, (_, i) =>
    addMonthsSafe(lastDoneDate, CARE_CHECKUP_INTERVAL_MONTHS * (i + 1))
  );
}

const SERVICE_PENDING_TYPES: ReminderType[] = [
  "service_reminder_7d",
  "service_due",
  "service_grace_ending",
];

function reminderKey(r: { type: string; ref_id: string | null; due_date: string }) {
  return `${r.type}|${r.ref_id ?? ""}|${r.due_date}`;
}

function birthdayInYear(dob: string, year: number): string {
  const month = Number(dob.slice(5, 7)) || 1;
  const day = Number(dob.slice(8, 10)) || 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return toISODate(new Date(Date.UTC(year, month - 1, Math.min(day, lastDay))));
}

/**
 * Every reminder the rules say should exist for the current data, each on its own date:
 * delivery thank-you (day 0), Google review (+3), per free service: 7 days before, due day
 * (which carries the booking link), last grace day, void notice (day after grace); after a visit:
 * feedback (+1) and Google review (+2); EMI: one reminder, EMI_REMINDER_DAYS_BEFORE days
 * before each EMI date; Customer birthday: within [today - 7d, today + 30d].
 */
function computeExpectedReminders(db: RideCareDatabase, today: string): ExpectedReminder[] {
  const out: ExpectedReminder[] = [];
  const scootyById = new Map(db.scooties.map((s) => [s.id, s]));
  const scootyByCustomer = new Map(db.scooties.map((s) => [s.customer_id, s]));

  for (const scooty of db.scooties) {
    const base = { model: scooty.model };
    out.push({
      customerId: scooty.customer_id,
      type: "delivery_thanks",
      refId: scooty.id,
      dueDate: scooty.delivery_date,
      ctx: base,
    });
    out.push({
      customerId: scooty.customer_id,
      type: "google_review_delivery",
      refId: scooty.id,
      dueDate: addDays(scooty.delivery_date, GOOGLE_REVIEW_AFTER_DELIVERY_DAYS),
      ctx: base,
    });
  }

  for (const svc of db.services) {
    const scooty = scootyById.get(svc.scooty_id);
    if (!scooty) continue;
    const graceEnd = getGraceEndDate(svc.due_date);
    const ctx = {
      model: scooty.model,
      service_number: svc.number,
      km_target: svc.km_target,
      due_date: svc.due_date,
      grace_end_date: graceEnd,
    };
    const add = (type: ReminderType, dueDate: string) =>
      out.push({ customerId: scooty.customer_id, type, refId: svc.id, dueDate, ctx });

    if (svc.status === "pending") {
      if (!svc.km_triggered) add("service_reminder_7d", addDays(svc.due_date, -7));
      add("service_due", svc.due_date);
      add("service_grace_ending", graceEnd);
      add("service_void", addDays(graceEnd, 1));
    } else if (svc.status === "void") {
      add("service_void", addDays(graceEnd, 1));
    } else if (svc.done_date) {
      add("service_feedback", addDays(svc.done_date, 1));
      add("google_review_service", addDays(svc.done_date, 2));
    }
    if (svc.status === "done" && svc.done_date) {
      const upcoming = db.services
        .filter((s) => s.scooty_id === svc.scooty_id && s.number > svc.number && s.status === "pending")
        .sort((a, b) => a.number - b.number)[0];
      out.push({
        customerId: scooty.customer_id,
        type: upcoming ? "service_completed" : "service_completed_final",
        refId: svc.id,
        dueDate: svc.done_date,
        ctx: upcoming
          ? {
              ...ctx,
              next_service_number: upcoming.number,
              next_km_target: upcoming.km_target,
              next_due_date: upcoming.due_date,
            }
          : ctx,
      });
    }
  }

  for (const scooty of db.scooties) {
    const lastDone = allFreeServicesDoneOn(db.services, scooty.id);
    if (!lastDone) continue;
    const ctx = { model: scooty.model };
    out.push({
      customerId: scooty.customer_id,
      type: "free_services_complete",
      refId: scooty.id,
      dueDate: addDays(lastDone, CARE_ADVICE_DELAY_DAYS),
      ctx,
    });
    for (const dueDate of careCheckupDates(lastDone)) {
      out.push({
        customerId: scooty.customer_id,
        type: "care_checkup_reminder",
        refId: scooty.id,
        dueDate,
        ctx,
      });
    }
  }

  for (const loan of db.loans) {
    if (loan.status !== "active") continue;
    const scooty = loan.scooty_id ? scootyById.get(loan.scooty_id) : undefined;
    const ctx = {
      model: scooty?.model || "Scooty",
      emi_date: loan.next_emi_date,
      company: loan.company,
      emi_amount: loan.emi_amount,
      emi_no: emiNumber(loan),
      tenure: loan.tenure_months,
    };
    const add = (type: ReminderType, dueDate: string) =>
      out.push({ customerId: loan.customer_id, type, refId: loan.id, dueDate, ctx });
    const remindOn = emiReminderDate(loan.next_emi_date);
    add("emi_reminder", scooty && remindOn < scooty.delivery_date ? scooty.delivery_date : remindOn);
  }

  const currentYear = Number(today.slice(0, 4));
  const birthdayWindowStart = addDays(today, -REMINDER_CATCHUP_DAYS);
  const birthdayWindowEnd = addDays(today, BIRTHDAY_LOOKAHEAD_DAYS);

  for (const customer of db.customers) {
    if (!customer.dob || customer.dob.length < 10) continue;
    const scooty = scootyByCustomer.get(customer.id);
    for (const yr of [currentYear - 1, currentYear, currentYear + 1]) {
      const bday = birthdayInYear(customer.dob, yr);
      if (bday >= birthdayWindowStart && bday <= birthdayWindowEnd) {
        out.push({
          customerId: customer.id,
          type: "birthday_wish",
          refId: customer.id,
          dueDate: bday,
          ctx: { model: scooty?.model || "Scooty" },
        });
      }
    }
  }

  return out;
}

export interface MaintenanceResult {
  voidedServiceIds: string[];
  pulledServices: Array<{
    id: string;
    due_date: string;
    km_triggered: boolean;
  }>;
  rolledLoans: Array<{
    id: string;
    next_emi_date: string;
    emis_paid: number;
    status: Loan["status"];
  }>;
  addedReminders: Reminder[];
  removedReminderIds: string[];
  addedActivity: ActivityEntry[];
  voidedServicesCount: number;
  rolledLoansCount: number;
  generatedRemindersCount: number;
}

/**
 * Idempotent auto-check, safe to run on every app load and from the daily cron:
 * 1. pending services past the 10-day grace become void with a Rs 100 charge,
 * 2. active loans whose EMI date has passed count that EMI as paid and roll to the next
 *    monthly date; when the paid count reaches the tenure the loan closes,
 * 3. missing reminder rows are created (future dates included; past ones only inside a
 *    short catch-up window so older history is not resurrected),
 * 4. still-pending reminders that no longer apply (service done/void, loan closed,
 *    paid EMI, legacy duplicate booking_link, or changed customer DOB) are dropped.
 */
export function runDailyMaintenance(
  db: RideCareDatabase,
  today: string
): { db: RideCareDatabase; result: MaintenanceResult } {
  const voidedServiceIds: string[] = [];
  const addedActivity: ActivityEntry[] = [];
  let services: ServiceRecord[] = db.services.map((svc) => {
    if (svc.status === "pending" && today > getGraceEndDate(svc.due_date)) {
      voidedServiceIds.push(svc.id);
      return { ...svc, status: "void", charge: VOID_SERVICE_CHARGE };
    }
    return svc;
  });

  // If an earlier service was completed while odometer already reached the next service's km_target,
  // pull ONLY the earliest remaining pending service for that scooty to today.
  const pulledServices: MaintenanceResult["pulledServices"] = [];
  const pulledServiceMap = new Map<string, ServiceRecord>();
  for (const scooty of db.scooties) {
    const nextPending = services
      .filter((s) => s.scooty_id === scooty.id && s.status === "pending")
      .sort((a, b) => a.number - b.number)[0];
    if (nextPending && scooty.last_km >= nextPending.km_target && nextPending.due_date > today) {
      const pulled: ServiceRecord = { ...nextPending, due_date: today, km_triggered: true };
      pulledServiceMap.set(nextPending.id, pulled);
      pulledServices.push({ id: nextPending.id, due_date: today, km_triggered: true });
      const entry = makeActivity(
        {
          customer_id: scooty.customer_id,
          scooty_id: scooty.id,
          kind: "service_due_km",
          title: `Free service ${nextPending.number} is due now`,
          detail: `${nextPending.km_target.toLocaleString("en-IN")} km reached before the month date.`,
        },
        `${today}T12:00:00.000Z`
      );
      entry.id = deterministicUuid(`service-due-km|${nextPending.id}`);
      addedActivity.push(entry);
    }
  }
  if (pulledServiceMap.size > 0) {
    services = services.map((s) => pulledServiceMap.get(s.id) ?? s);
  }

  const rolledLoans: MaintenanceResult["rolledLoans"] = [];
  const loans: Loan[] = db.loans.map((loan) => {
    if (loan.status === "active" && loan.next_emi_date < today) {
      const { loan: rolled, events } = rollLoanWithEvents(loan, today);
      for (const ev of events) {
        const entry = makeActivity(
          {
            customer_id: loan.customer_id,
            scooty_id: loan.scooty_id,
            kind: ev.closed ? "loan_closed" : "emi_paid",
            title: ev.closed
              ? `Loan closed: all ${loan.tenure_months} EMIs paid`
              : `EMI ${ev.emiNo} of ${loan.tenure_months} paid`,
            detail: `${loan.company} · ${formatRupees(loan.emi_amount)} · due ${ev.emiDate}`,
          },
          `${ev.emiDate}T12:00:00.000Z`
        );
        entry.id = deterministicUuid(
          `emi-activity|${loan.id}|${ev.emiDate}|${ev.closed ? "closed" : ev.emiNo}`
        );
        addedActivity.push(entry);
      }
      rolledLoans.push({
        id: loan.id,
        next_emi_date: rolled.next_emi_date,
        emis_paid: rolled.emis_paid,
        status: rolled.status,
      });
      return rolled;
    }
    return loan;
  });

  const working: RideCareDatabase = { ...db, services, loans };

  const serviceById = new Map(services.map((s) => [s.id, s]));
  const loanById = new Map(loans.map((l) => [l.id, l]));
  const expectedKeys = new Set(
    computeExpectedReminders(working, today).map((e) =>
      reminderKey({ type: e.type, ref_id: e.refId, due_date: e.dueDate })
    )
  );
  const removedReminderIds: string[] = [];
  const kept: Reminder[] = [];
  for (const r of db.reminders) {
    let stale = false;
    if (r.status === "pending") {
      if (r.type === "booking_link") {
        stale = true;
      } else if (r.type === "birthday_wish" || CARE_TYPES.includes(r.type)) {
        stale = !expectedKeys.has(reminderKey(r));
      } else if (r.ref_id && SERVICE_COMPLETED_TYPES.includes(r.type)) {
        const svc = serviceById.get(r.ref_id);
        stale = !!svc && (svc.status !== "done" || svc.done_date !== r.due_date);
      } else if (r.ref_id) {
        const svc = serviceById.get(r.ref_id);
        if (svc) {
          if (SERVICE_PENDING_TYPES.includes(r.type)) stale = svc.status !== "pending";
          else if (r.type === "service_void") stale = svc.status === "done" || svc.status === "paid";
          if (
            !stale &&
            svc.status === "pending" &&
            (SERVICE_PENDING_TYPES.includes(r.type) || r.type === "service_void")
          ) {
            const moved = !expectedKeys.has(reminderKey(r));
            const pulledEarly = svc.km_triggered === true && r.type === "service_reminder_7d";
            stale = moved || pulledEarly;
          }
        }
        const loan = loanById.get(r.ref_id);
        if (loan && r.type === "emi_reminder") {
          stale = loan.status !== "active" || !expectedKeys.has(reminderKey(r));
        }
      }
    }
    if (stale) removedReminderIds.push(r.id);
    else kept.push(r);
  }

  const existing = new Set(kept.map(reminderKey));
  const completionSlots = new Set(
    kept
      .filter((r) => SERVICE_COMPLETED_TYPES.includes(r.type))
      .map((r) => `${r.ref_id ?? ""}|${r.due_date}`)
  );
  const careHandled = new Set<string>();
  const existingActivityIds = new Set(working.activity.map((a) => a.id));
  const dedupedActivity = addedActivity.filter((a) => !existingActivityIds.has(a.id));

  const customers = new Map(db.customers.map((c) => [c.id, c]));
  const earliest = addDays(today, -REMINDER_CATCHUP_DAYS);
  const nowIso = new Date().toISOString();
  const addedReminders: Reminder[] = [];

  for (const exp of computeExpectedReminders(working, today)) {
    if (exp.dueDate < earliest) continue;
    const customer = customers.get(exp.customerId);
    if (!customer) continue;
    if (exp.type === "care_checkup_reminder") {
      // Rolling schedule: only the next check-up exists at a time, never two for the same cycle.
      const slot = `${exp.type}|${exp.refId}`;
      if (careHandled.has(slot)) continue;
      careHandled.add(slot);
      const nearExisting = kept.some(
        (r) =>
          r.type === exp.type &&
          r.ref_id === exp.refId &&
          Math.abs(daysBetween(r.due_date, exp.dueDate)) < CARE_CHECKUP_MIN_GAP_DAYS
      );
      if (nearExisting) continue;
    }
    const key = reminderKey({ type: exp.type, ref_id: exp.refId, due_date: exp.dueDate });
    if (existing.has(key)) continue;
    if (SERVICE_COMPLETED_TYPES.includes(exp.type)) {
      const slot = `${exp.refId}|${exp.dueDate}`;
      if (completionSlots.has(slot)) continue;
      completionSlots.add(slot);
    }
    if (exp.type === "free_services_complete") {
      const slot = `${exp.type}|${exp.refId}`;
      if (kept.some((r) => r.type === exp.type && r.ref_id === exp.refId) || careHandled.has(slot)) {
        continue;
      }
      careHandled.add(slot);
    }
    existing.add(key);
    addedReminders.push({
      id: generateUuid(),
      customer_id: exp.customerId,
      type: exp.type,
      ref_id: exp.refId,
      due_date: exp.dueDate,
      status: "pending",
      channel: null,
      sent_at: null,
      opened_at: null,
      opened_channel: null,
      channel_log: {},
      message_text: renderBilingualMessage(db.templates, exp.type, {
        customer_name: customer.name,
        settings: db.settings,
        ...exp.ctx,
      }),
      created_at: nowIso,
    });
  }

  return {
    db: {
      ...working,
      reminders: [...addedReminders, ...kept],
      activity:
        dedupedActivity.length > 0 ? [...dedupedActivity, ...working.activity] : working.activity,
    },
    result: {
      voidedServiceIds,
      pulledServices,
      rolledLoans,
      addedReminders,
      removedReminderIds,
      addedActivity: dedupedActivity,
      voidedServicesCount: voidedServiceIds.length,
      rolledLoansCount: rolledLoans.length,
      generatedRemindersCount: addedReminders.length,
    },
  };
}

function emiReminderDate(emiDate: string): string {
  return addDays(emiDate, -EMI_REMINDER_DAYS_BEFORE);
}

/**
 * Re-renders `status === "pending"` template-based reminders from current `templates` and `settings`.
 * Never touches `sent` or `skipped` reminders, and never overwrites `festival_wish` messages.
 */
export function refreshPendingReminderMessages(
  db: RideCareDatabase,
  today: string
): {
  reminders: Reminder[];
  updated: Array<{ id: string; message_text: string }>;
} {
  const customers = new Map(db.customers.map((c) => [c.id, c]));
  const expectedByKey = new Map<string, ExpectedReminder>();
  for (const exp of computeExpectedReminders(db, today)) {
    expectedByKey.set(
      reminderKey({ type: exp.type, ref_id: exp.refId, due_date: exp.dueDate }),
      exp
    );
  }

  const updated: Array<{ id: string; message_text: string }> = [];
  const reminders = db.reminders.map((r) => {
    if (r.status !== "pending" || r.type === "festival_wish") return r;
    const exp = expectedByKey.get(reminderKey(r));
    if (!exp) return r;
    const customer = customers.get(r.customer_id);
    if (!customer) return r;
    const nextText = renderBilingualMessage(db.templates, exp.type, {
      customer_name: customer.name,
      settings: db.settings,
      ...exp.ctx,
    });
    if (!nextText || nextText === r.message_text) return r;
    updated.push({ id: r.id, message_text: nextText });
    return { ...r, message_text: nextText };
  });

  return { reminders, updated };
}
