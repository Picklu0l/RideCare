import type {
  AppSettings,
  Customer,
  Loan,
  MessageTemplate,
  Reminder,
  ReminderType,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";
import { renderBilingualMessage } from "@/lib/templates";
import { addDays, addMonthsSafe, daysBetween, generateUuid, nextMonthlyDateForDay } from "@/lib/utils";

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

export function generateDeliveryReminders(params: {
  customer: Customer;
  scooty: Scooty;
  services: ServiceRecord[];
  loan?: Loan | null;
  templates: MessageTemplate[];
  settings: AppSettings;
}): Reminder[] {
  const { customer, scooty, services, loan, templates, settings } = params;
  const now = new Date().toISOString();
  const list: Reminder[] = [];

  const pushReminder = (
    type: ReminderType,
    refId: string,
    dueDate: string,
    extra: Partial<{
      service_number: number;
      km_target: number;
      due_date: string;
      grace_end_date: string;
      emi_date: string;
      company: string;
    }> = {}
  ) => {
    list.push({
      id: generateUuid(),
      customer_id: customer.id,
      type,
      ref_id: refId,
      due_date: dueDate,
      status: "pending",
      channel: null,
      sent_at: null,
      message_text: renderBilingualMessage(templates, type, {
        customer_name: customer.name,
        model: scooty.model,
        reg_no: scooty.reg_no,
        settings,
        ...extra,
      }),
      created_at: now,
    });
  };

  // Delivery thank-you + post-delivery Google review
  pushReminder("delivery_thanks", scooty.id, scooty.delivery_date);
  pushReminder("google_review_delivery", scooty.id, addDays(scooty.delivery_date, 3));

  // Service reminders for all 3 free services
  for (const svc of services) {
    const graceEnd = getGraceEndDate(svc.due_date);
    const common = {
      service_number: svc.number,
      km_target: svc.km_target,
      due_date: svc.due_date,
      grace_end_date: graceEnd,
    };
    pushReminder("service_reminder_7d", svc.id, addDays(svc.due_date, -7), common);
    pushReminder("service_due", svc.id, svc.due_date, common);
    pushReminder("service_grace_ending", svc.id, graceEnd, common);
    pushReminder("service_void", svc.id, addDays(graceEnd, 1), common);
  }

  // Loan EMI reminders if applicable
  if (loan && loan.status === "active") {
    list.push(
      ...generateLoanReminders({
        customer,
        scooty,
        loan,
        templates,
        settings,
      })
    );
  }

  return list;
}

export function generateLoanReminders(params: {
  customer: Customer;
  scooty?: Scooty | null;
  loan: Loan;
  templates: MessageTemplate[];
  settings: AppSettings;
}): Reminder[] {
  const { customer, scooty, loan, templates, settings } = params;
  const now = new Date().toISOString();
  const specs: Array<{ type: ReminderType; offset: number }> = [
    { type: "emi_3d", offset: -3 },
    { type: "emi_1d", offset: -1 },
    { type: "emi_due", offset: 0 },
  ];

  return specs.map((spec) => ({
    id: generateUuid(),
    customer_id: customer.id,
    type: spec.type,
    ref_id: loan.id,
    due_date: addDays(loan.next_emi_date, spec.offset),
    status: "pending",
    channel: null,
    sent_at: null,
    message_text: renderBilingualMessage(templates, spec.type, {
      customer_name: customer.name,
      model: scooty?.model || "Scooty",
      reg_no: scooty?.reg_no || "",
      emi_date: loan.next_emi_date,
      company: loan.company,
      settings,
    }),
    created_at: now,
  }));
}

export function generateServiceCompletedReminders(params: {
  customer: Customer;
  scooty: Scooty;
  service: ServiceRecord;
  doneDate: string;
  templates: MessageTemplate[];
  settings: AppSettings;
}): Reminder[] {
  const { customer, scooty, service, doneDate, templates, settings } = params;
  const now = new Date().toISOString();

  return [
    {
      id: generateUuid(),
      customer_id: customer.id,
      type: "service_feedback",
      ref_id: service.id,
      due_date: addDays(doneDate, 1),
      status: "pending",
      channel: null,
      sent_at: null,
      message_text: renderBilingualMessage(templates, "service_feedback", {
        customer_name: customer.name,
        model: scooty.model,
        reg_no: scooty.reg_no,
        service_number: service.number,
        settings,
      }),
      created_at: now,
    },
    {
      id: generateUuid(),
      customer_id: customer.id,
      type: "google_review_service",
      ref_id: service.id,
      due_date: addDays(doneDate, 2),
      status: "pending",
      channel: null,
      sent_at: null,
      message_text: renderBilingualMessage(templates, "google_review_service", {
        customer_name: customer.name,
        model: scooty.model,
        reg_no: scooty.reg_no,
        service_number: service.number,
        settings,
      }),
      created_at: now,
    },
  ];
}

export interface CronMaintenanceResult {
  voidedServicesCount: number;
  rolledLoansCount: number;
  generatedRemindersCount: number;
  newReminders: Reminder[];
}

/**
 * Evaluates all services, loans, and deliveries against `today` (YYYY-MM-DD):
 * 1. Marks pending services past the 10-day grace period as `void` with `charge = 100`.
 * 2. Rolls forward active loans whose `next_emi_date < today` to the upcoming month.
 * 3. Idempotently ensures reminders due today (and upcoming 7-day window) exist.
 */
export function runDailyMaintenance(
  db: RideCareDatabase,
  today: string
): { db: RideCareDatabase; result: CronMaintenanceResult } {
  const customerMap = new Map(db.customers.map((c) => [c.id, c]));
  const scootyMap = new Map(db.scooties.map((s) => [s.id, s]));
  const existingKeys = new Set(
    db.reminders
      .filter((r) => r.ref_id)
      .map((r) => `${r.type}|${r.ref_id}|${r.due_date}`)
  );

  let voidedServicesCount = 0;
  const updatedServices = db.services.map((svc) => {
    const graceEnd = getGraceEndDate(svc.due_date);
    if (svc.status === "pending" && today > graceEnd) {
      voidedServicesCount += 1;
      return {
        ...svc,
        status: "void" as const,
        charge: VOID_SERVICE_CHARGE,
      };
    }
    return svc;
  });

  let rolledLoansCount = 0;
  const updatedLoans = db.loans.map((loan) => {
    if (loan.status === "active" && loan.next_emi_date < today) {
      rolledLoansCount += 1;
      return {
        ...loan,
        next_emi_date: nextMonthlyDateForDay(today, loan.emi_day),
      };
    }
    return loan;
  });

  const newReminders: Reminder[] = [];
  const now = new Date().toISOString();

  const maybeAddReminder = (
    customerId: string,
    type: ReminderType,
    refId: string,
    dueDate: string,
    ctxVars: {
      model?: string;
      reg_no?: string;
      service_number?: number;
      km_target?: number;
      due_date?: string;
      grace_end_date?: string;
      emi_date?: string;
      company?: string;
    }
  ) => {
    // Only generate reminders for today or within the past/near horizon when missing
    if (dueDate > today) return;
    const key = `${type}|${refId}|${dueDate}`;
    if (existingKeys.has(key)) return;
    const customer = customerMap.get(customerId);
    if (!customer) return;

    existingKeys.add(key);
    newReminders.push({
      id: generateUuid(),
      customer_id: customerId,
      type,
      ref_id: refId,
      due_date: dueDate,
      status: "pending",
      channel: null,
      sent_at: null,
      message_text: renderBilingualMessage(db.templates, type, {
        customer_name: customer.name,
        settings: db.settings,
        ...ctxVars,
      }),
      created_at: now,
    });
  };

  // Scooties -> delivery thanks & review
  for (const scooty of db.scooties) {
    if (scooty.delivery_date === today) {
      maybeAddReminder(scooty.customer_id, "delivery_thanks", scooty.id, scooty.delivery_date, {
        model: scooty.model,
        reg_no: scooty.reg_no,
      });
    }
    const reviewDate = addDays(scooty.delivery_date, 3);
    if (reviewDate === today) {
      maybeAddReminder(scooty.customer_id, "google_review_delivery", scooty.id, reviewDate, {
        model: scooty.model,
        reg_no: scooty.reg_no,
      });
    }
  }

  // Services -> 7d before, due date, last grace day, void notice
  for (const svc of updatedServices) {
    const scooty = scootyMap.get(svc.scooty_id);
    if (!scooty) continue;
    const graceEnd = getGraceEndDate(svc.due_date);
    const common = {
      model: scooty.model,
      reg_no: scooty.reg_no,
      service_number: svc.number,
      km_target: svc.km_target,
      due_date: svc.due_date,
      grace_end_date: graceEnd,
    };

    if (svc.status === "pending") {
      if (addDays(svc.due_date, -7) === today) {
        maybeAddReminder(scooty.customer_id, "service_reminder_7d", svc.id, today, common);
      }
      if (svc.due_date === today) {
        maybeAddReminder(scooty.customer_id, "service_due", svc.id, today, common);
      }
      if (graceEnd === today) {
        maybeAddReminder(scooty.customer_id, "service_grace_ending", svc.id, today, common);
      }
    }

    if (svc.status === "void" && addDays(graceEnd, 1) === today) {
      maybeAddReminder(scooty.customer_id, "service_void", svc.id, today, common);
    }

    if ((svc.status === "done" || svc.status === "paid") && svc.done_date) {
      if (addDays(svc.done_date, 1) === today) {
        maybeAddReminder(scooty.customer_id, "service_feedback", svc.id, today, common);
      }
      if (addDays(svc.done_date, 2) === today) {
        maybeAddReminder(scooty.customer_id, "google_review_service", svc.id, today, common);
      }
    }
  }

  // Active Loans -> 3d, 1d, due today
  for (const loan of updatedLoans) {
    if (loan.status !== "active") continue;
    const scooty = loan.scooty_id ? scootyMap.get(loan.scooty_id) : undefined;
    const ctx = {
      model: scooty?.model || "Scooty",
      reg_no: scooty?.reg_no || "",
      emi_date: loan.next_emi_date,
      company: loan.company,
    };
    if (addDays(loan.next_emi_date, -3) === today) {
      maybeAddReminder(loan.customer_id, "emi_3d", loan.id, today, ctx);
    }
    if (addDays(loan.next_emi_date, -1) === today) {
      maybeAddReminder(loan.customer_id, "emi_1d", loan.id, today, ctx);
    }
    if (loan.next_emi_date === today) {
      maybeAddReminder(loan.customer_id, "emi_due", loan.id, today, ctx);
    }
  }

  return {
    db: {
      ...db,
      services: updatedServices,
      loans: updatedLoans,
      reminders: [...newReminders, ...db.reminders],
    },
    result: {
      voidedServicesCount,
      rolledLoansCount,
      generatedRemindersCount: newReminders.length,
      newReminders,
    },
  };
}
