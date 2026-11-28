import type {
  ActivityEntry,
  Loan,
  Reminder,
  ReminderType,
  RideCareDatabase,
  ServiceRecord,
} from "@/types/ridecare";
import { renderBilingualMessage } from "@/lib/templates";
import { addDays, addMonthsSafe, daysBetween, generateUuid } from "@/lib/utils";
import { emiNumber, formatRupees, rollLoanWithEvents } from "@/lib/loan";
import { makeActivity } from "@/lib/activity-entry";

export const SERVICE_GRACE_DAYS = 10;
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

export function computeServiceState(service: ServiceRecord, today: string): ComputedServiceState {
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

  if (service.status === "void" || today > graceEndDate) {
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

export const REMINDER_CATCHUP_DAYS = 7;
export const GOOGLE_REVIEW_AFTER_DELIVERY_DAYS = 3;

interface ExpectedReminder {
  customerId: string;
  type: ReminderType;
  refId: string;
  dueDate: string;
  ctx: {
    model?: string;
    reg_no?: string;
    service_number?: number;
    km_target?: number;
    due_date?: string;
    grace_end_date?: string;
    emi_date?: string;
    company?: string;
    emi_amount?: number;
    emi_no?: number;
    tenure?: number;
  };
}

const SERVICE_PENDING_TYPES: ReminderType[] = [
  "service_reminder_7d",
  "service_due",
  "booking_link",
  "service_grace_ending",
];

export function reminderKey(r: { type: string; ref_id: string | null; due_date: string }) {
  return `${r.type}|${r.ref_id ?? ""}|${r.due_date}`;
}

/**
 * Every reminder the rules say should exist for the current data, each on its own date:
 * delivery thank-you (day 0), Google review (+3), per free service: 7 days before, due day,
 * booking link (due day), last grace day, void notice (day after grace); after a visit:
 * feedback (+1) and Google review (+2); EMI: 3 days before, 1 day before, on the date.
 */
export function computeExpectedReminders(db: RideCareDatabase): ExpectedReminder[] {
  const out: ExpectedReminder[] = [];
  const scootyById = new Map(db.scooties.map((s) => [s.id, s]));

  for (const scooty of db.scooties) {
    const base = { model: scooty.model, reg_no: scooty.reg_no };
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
      reg_no: scooty.reg_no,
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
      add("booking_link", svc.due_date);
      add("service_grace_ending", graceEnd);
      add("service_void", addDays(graceEnd, 1));
    } else if (svc.status === "void") {
      add("service_void", addDays(graceEnd, 1));
    } else if (svc.done_date) {
      add("service_feedback", addDays(svc.done_date, 1));
      add("google_review_service", addDays(svc.done_date, 2));
    }
  }

  for (const loan of db.loans) {
    if (loan.status !== "active") continue;
    const scooty = loan.scooty_id ? scootyById.get(loan.scooty_id) : undefined;
    const ctx = {
      model: scooty?.model || "Scooty",
      reg_no: scooty?.reg_no || "",
      emi_date: loan.next_emi_date,
      company: loan.company,
      emi_amount: loan.emi_amount,
      emi_no: emiNumber(loan),
      tenure: loan.tenure_months,
    };
    const add = (type: ReminderType, dueDate: string) =>
      out.push({ customerId: loan.customer_id, type, refId: loan.id, dueDate, ctx });
    add("emi_3d", addDays(loan.next_emi_date, -3));
    add("emi_1d", addDays(loan.next_emi_date, -1));
    add("emi_due", loan.next_emi_date);
  }

  return out;
}

export interface MaintenanceResult {
  voidedServiceIds: string[];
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
 * 4. still-pending reminders that no longer apply (service done/void, loan closed) are dropped.
 */
export function runDailyMaintenance(
  db: RideCareDatabase,
  today: string
): { db: RideCareDatabase; result: MaintenanceResult } {
  const voidedServiceIds: string[] = [];
  const services: ServiceRecord[] = db.services.map((svc) => {
    if (svc.status === "pending" && today > getGraceEndDate(svc.due_date)) {
      voidedServiceIds.push(svc.id);
      return { ...svc, status: "void", charge: VOID_SERVICE_CHARGE };
    }
    return svc;
  });

  const rolledLoans: MaintenanceResult["rolledLoans"] = [];
  const addedActivity: ActivityEntry[] = [];
  const loans: Loan[] = db.loans.map((loan) => {
    if (loan.status === "active" && loan.next_emi_date < today) {
      const { loan: rolled, events } = rollLoanWithEvents(loan, today);
      for (const ev of events) {
        addedActivity.push(
          makeActivity(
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
          )
        );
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
    computeExpectedReminders(working).map((e) =>
      reminderKey({ type: e.type, ref_id: e.refId, due_date: e.dueDate })
    )
  );
  const removedReminderIds: string[] = [];
  const kept: Reminder[] = [];
  for (const r of db.reminders) {
    let stale = false;
    if (r.status === "pending" && r.ref_id) {
      const svc = serviceById.get(r.ref_id);
      if (svc) {
        if (SERVICE_PENDING_TYPES.includes(r.type)) stale = svc.status !== "pending";
        else if (r.type === "service_void") stale = svc.status === "done" || svc.status === "paid";
        if (
          !stale &&
          svc.status === "pending" &&
          (SERVICE_PENDING_TYPES.includes(r.type) || r.type === "service_void")
        ) {
          const moved = r.due_date >= today && !expectedKeys.has(reminderKey(r));
          const pulledEarly = svc.km_triggered === true && r.type === "service_reminder_7d";
          stale = moved || pulledEarly;
        }
      }
      const loan = loanById.get(r.ref_id);
      if (loan && (r.type === "emi_3d" || r.type === "emi_1d" || r.type === "emi_due")) {
        stale = loan.status !== "active" || (r.due_date >= today && !isLoanCycleDate(loan, r));
      }
    }
    if (stale) removedReminderIds.push(r.id);
    else kept.push(r);
  }

  const existing = new Set(kept.map(reminderKey));
  const customers = new Map(db.customers.map((c) => [c.id, c]));
  const earliest = addDays(today, -REMINDER_CATCHUP_DAYS);
  const nowIso = new Date().toISOString();
  const addedReminders: Reminder[] = [];

  for (const exp of computeExpectedReminders(working)) {
    if (exp.dueDate < earliest) continue;
    const customer = customers.get(exp.customerId);
    if (!customer) continue;
    const key = reminderKey({ type: exp.type, ref_id: exp.refId, due_date: exp.dueDate });
    if (existing.has(key)) continue;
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
      activity: addedActivity.length > 0 ? [...addedActivity, ...working.activity] : working.activity,
    },
    result: {
      voidedServiceIds,
      rolledLoans,
      addedReminders,
      removedReminderIds,
      addedActivity,
      voidedServicesCount: voidedServiceIds.length,
      rolledLoansCount: rolledLoans.length,
      generatedRemindersCount: addedReminders.length,
    },
  };
}

function isLoanCycleDate(loan: Loan, r: Reminder): boolean {
  const offset = r.type === "emi_3d" ? -3 : r.type === "emi_1d" ? -1 : 0;
  return addDays(loan.next_emi_date, offset) === r.due_date;
}
