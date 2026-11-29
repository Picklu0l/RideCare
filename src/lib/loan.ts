import type { Loan, NewLoanInput } from "@/types/ridecare";
import { FINANCE_COMPANIES } from "@/lib/config";
import { dateInIndia, parseISODate, toISODate } from "@/lib/utils";

const LOAN_COMPANIES = FINANCE_COMPANIES.map((c) => c.name);
export const DEFAULT_TENURE_MONTHS = 12;

const rupeeFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatRupees(amount: number): string {
  return `₹${rupeeFormatter.format(Math.round(amount || 0))}`;
}

function emiDayFor(company: string): number | null {
  return FINANCE_COMPANIES.find((c) => c.name === company)?.emiDay ?? null;
}

export function isValidIsoDate(value: string | undefined | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISODate(parseISODate(value)) === value;
}

/** The day of month the owner picked, e.g. 31 for "2026-01-31". */
export function emiDayFromDate(dateStr: string): number {
  return Number(dateStr.slice(8, 10));
}

/**
 * The day of month every EMI falls on: the day the owner chose when creating or editing the
 * loan, else the finance company's fixed day, else the day of the next EMI date.
 */
export function effectiveEmiDay(
  loan: Pick<Loan, "company" | "next_emi_date"> & { emi_day?: number | null }
): number {
  const own = loan.emi_day;
  if (typeof own === "number" && Number.isInteger(own) && own >= 1 && own <= 31) return own;
  return emiDayFor(loan.company) ?? emiDayFromDate(loan.next_emi_date);
}

/** The company-rule first EMI: Bajaj on the 1st, Akasa on the 5th, strictly after `anchorDate`. */
export function defaultFirstEmiDate(company: string, anchorDate: string): string {
  return firstEmiDateAfter(anchorDate, emiDayFor(company) ?? 1);
}

/** Every EMI date from `firstDate`, one per month on the same day (clamped in short months). */
export function emiScheduleFrom(firstDate: string, tenureMonths: number, emiDay = emiDayFromDate(firstDate)): string[] {
  const dates: string[] = [];
  let current = firstDate;
  for (let i = 0; i < Math.max(1, tenureMonths); i += 1) {
    dates.push(current);
    current = nextMonthEmiDate(current, emiDay);
  }
  return dates;
}

/** Sets a new next EMI date; every later date rolls monthly from its day. */
export function withNextEmiDate<T extends Pick<Loan, "next_emi_date"> & { emi_day?: number | null }>(
  loan: T,
  nextEmiDate: string
): T {
  return { ...loan, next_emi_date: nextEmiDate, emi_day: emiDayFromDate(nextEmiDate) };
}

export function applyLoanEdits(
  target: Loan,
  patch: Partial<Pick<Loan, "company" | "emi_amount" | "tenure_months" | "emis_paid" | "next_emi_date">>
): Loan {
  const tenure = Math.max(1, Math.round(patch.tenure_months ?? target.tenure_months));
  const paid = Math.max(0, Math.min(tenure, Math.round(patch.emis_paid ?? target.emis_paid)));
  const dateChanged = !!patch.next_emi_date && patch.next_emi_date !== target.next_emi_date;
  const companyChanged = !!patch.company && patch.company !== target.company;
  const nextCompany = patch.company ?? target.company;
  const nextDate = patch.next_emi_date ?? target.next_emi_date;
  const nextEmiDay = dateChanged
    ? emiDayFromDate(nextDate)
    : companyChanged
    ? emiDayFor(nextCompany) ?? emiDayFromDate(nextDate)
    : target.emi_day ?? null;

  return {
    ...target,
    ...patch,
    company: nextCompany,
    next_emi_date: nextDate,
    emi_day: nextEmiDay,
    tenure_months: tenure,
    emis_paid: paid,
    emi_amount: Math.max(0, Math.round(patch.emi_amount ?? target.emi_amount)),
    status: paid >= tenure ? "closed" : "active",
  };
}

function emiDateInMonth(year: number, monthIndex: number, emiDay: number): string {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return toISODate(new Date(Date.UTC(year, monthIndex, Math.min(emiDay, lastDay))));
}

/** The first date after `dateStr` that falls on `emiDay` of a month. */
export function firstEmiDateAfter(dateStr: string, emiDay: number): string {
  const base = parseISODate(dateStr);
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth();
  const thisMonth = emiDateInMonth(y, m, emiDay);
  return thisMonth > dateStr ? thisMonth : emiDateInMonth(y, m + 1, emiDay);
}

/** The EMI date in the month after `dateStr`. */
function nextMonthEmiDate(dateStr: string, emiDay: number): string {
  const base = parseISODate(dateStr);
  return emiDateInMonth(base.getUTCFullYear(), base.getUTCMonth() + 1, emiDay);
}

export function emiNumber(loan: Pick<Loan, "emis_paid" | "tenure_months">): number {
  return Math.min(loan.emis_paid + 1, loan.tenure_months);
}

/** "EMI 3 of 12" for the instalment due next; closed loans read "All 12 EMIs paid". */
export function loanProgressLabel(
  loan: Pick<Loan, "emis_paid" | "tenure_months" | "status">
): string {
  if (loan.status === "closed" || loan.emis_paid >= loan.tenure_months) {
    return `All ${loan.tenure_months} EMIs paid`;
  }
  return `EMI ${emiNumber(loan)} of ${loan.tenure_months}`;
}

export function loanPercentPaid(loan: Pick<Loan, "emis_paid" | "tenure_months">): number {
  if (loan.tenure_months <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((loan.emis_paid / loan.tenure_months) * 100)));
}

/**
 * Counts one EMI as paid and moves the next date forward one month. When the paid count
 * reaches the tenure the loan becomes closed, so its EMI reminder stops.
 */
export function advanceLoanOneCycle(loan: Loan): Loan {
  if (loan.status !== "active") return loan;
  const emisPaid = Math.min(loan.emis_paid + 1, loan.tenure_months);
  if (emisPaid >= loan.tenure_months) {
    return { ...loan, emis_paid: emisPaid, status: "closed" };
  }
  return {
    ...loan,
    emis_paid: emisPaid,
    next_emi_date: nextMonthEmiDate(loan.next_emi_date, effectiveEmiDay(loan)),
  };
}

/**
 * The loan starts on `start_date || deliveryDate`. The first EMI is `first_emi_date` when the
 * owner picked one (it must fall after the start date), else the company's next fixed date.
 */
export function buildLoan(
  base: { id: string; customer_id: string; scooty_id: string; created_at: string },
  input: NewLoanInput,
  deliveryDate: string
): Loan {
  const company = emiDayFor(input.company) ? input.company : LOAN_COMPANIES[0];
  const anchorDate = input.start_date || deliveryDate;
  const picked = isValidIsoDate(input.first_emi_date) && input.first_emi_date > anchorDate;
  const firstEmi = picked
    ? (input.first_emi_date as string)
    : defaultFirstEmiDate(company, anchorDate);
  return {
    ...base,
    company,
    emi_amount: Math.max(0, Math.round(input.emi_amount)),
    tenure_months: Math.max(1, Math.round(input.tenure_months)),
    emis_paid: 0,
    next_emi_date: firstEmi,
    emi_day: picked ? emiDayFromDate(firstEmi) : emiDayFor(company) ?? emiDayFromDate(firstEmi),
    status: "active",
  };
}

export function normalizeLoan(raw: Partial<Loan> & { id: string }): Loan {
  return {
    id: raw.id,
    customer_id: raw.customer_id || "",
    scooty_id: raw.scooty_id ?? null,
    company: raw.company || LOAN_COMPANIES[0],
    emi_amount: Number(raw.emi_amount) || 0,
    tenure_months: Number(raw.tenure_months) || DEFAULT_TENURE_MONTHS,
    emis_paid: Number(raw.emis_paid) || 0,
    next_emi_date: raw.next_emi_date || dateInIndia(raw.created_at || new Date().toISOString()),
    emi_day:
      typeof raw.emi_day === "number" && raw.emi_day >= 1 && raw.emi_day <= 31
        ? Math.round(raw.emi_day)
        : null,
    status: raw.status === "closed" ? "closed" : "active",
    created_at: raw.created_at || new Date().toISOString(),
  };
}

export interface LoanRollEvent {
  emiDate: string;
  emiNo: number;
  closed: boolean;
}

/** Counts every EMI whose date has already passed (date < today) as paid. */
export function rollLoanWithEvents(
  loan: Loan,
  today: string
): { loan: Loan; events: LoanRollEvent[] } {
  const events: LoanRollEvent[] = [];
  let current = loan;
  let guard = 0;
  while (current.status === "active" && current.next_emi_date < today && guard < 600) {
    const next = advanceLoanOneCycle(current);
    events.push({ emiDate: current.next_emi_date, emiNo: next.emis_paid, closed: next.status === "closed" });
    current = next;
    guard += 1;
  }
  return { loan: current, events };
}
