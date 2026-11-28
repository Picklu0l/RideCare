import type { Loan, NewLoanInput } from "@/types/ridecare";
import { addDays, parseISODate, toISODate } from "@/lib/utils";

export const LOAN_COMPANIES = ["Bajaj Finance", "Akasa Finance"] as const;
export const OTHER_COMPANY = "Other";
export const DEFAULT_TENURE_MONTHS = 12;

const rupeeFormatter = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatRupees(amount: number): string {
  return `₹${rupeeFormatter.format(Math.round(amount || 0))}`;
}

/** Same day-of-month one month later, clamped to the end of shorter months. */
export function nextEmiDateAfter(dateStr: string, emiDay: number): string {
  const base = parseISODate(dateStr);
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toISODate(new Date(Date.UTC(y, m, Math.min(emiDay, lastDay))));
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
 * reaches the tenure the loan becomes closed, so its EMI reminders stop.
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
    next_emi_date: nextEmiDateAfter(loan.next_emi_date, loan.emi_day),
  };
}

/** Applies every EMI date that has already passed (date < today). */
export function rollLoanToToday(loan: Loan, today: string): Loan {
  let current = loan;
  let guard = 0;
  while (current.status === "active" && current.next_emi_date < today && guard < 600) {
    current = advanceLoanOneCycle(current);
    guard += 1;
  }
  return current;
}

export function buildLoan(
  base: { id: string; customer_id: string; scooty_id: string | null; created_at: string },
  input: NewLoanInput
): Loan {
  const tenure = Math.max(1, Math.round(input.tenure_months));
  const paid = Math.max(0, Math.min(Math.round(input.emis_paid ?? 0), tenure));
  return {
    ...base,
    company: input.company.trim() || LOAN_COMPANIES[0],
    loan_ref_id: "",
    emi_amount: Math.max(0, Math.round(input.emi_amount)),
    tenure_months: tenure,
    emis_paid: paid,
    start_date: input.start_date,
    emi_day: Number(input.next_emi_date.slice(8, 10)) || 5,
    next_emi_date: input.next_emi_date,
    status: paid >= tenure ? "closed" : "active",
  };
}

export function defaultNextEmiDate(startDate: string): string {
  return nextEmiDateAfter(startDate, Number(startDate.slice(8, 10)) || 5);
}

export function normalizeLoan(raw: Partial<Loan> & { id: string }): Loan {
  const created = (raw.created_at || new Date().toISOString()).slice(0, 10);
  return {
    id: raw.id,
    customer_id: raw.customer_id || "",
    scooty_id: raw.scooty_id ?? null,
    company: raw.company || LOAN_COMPANIES[0],
    loan_ref_id: raw.loan_ref_id || "",
    emi_amount: Number(raw.emi_amount) || 0,
    tenure_months: Number(raw.tenure_months) || DEFAULT_TENURE_MONTHS,
    emis_paid: Number(raw.emis_paid) || 0,
    start_date: raw.start_date || addDays(created, 0),
    emi_day: raw.emi_day || 5,
    next_emi_date: raw.next_emi_date || created,
    status: raw.status === "closed" ? "closed" : "active",
    created_at: raw.created_at || new Date().toISOString(),
  };
}

export interface LoanRollEvent {
  emiDate: string;
  emiNo: number;
  closed: boolean;
}

/** Same as rollLoanToToday, also returning each EMI that was counted. */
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
