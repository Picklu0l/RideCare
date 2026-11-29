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
  const emiDay = emiDayFor(loan.company) ?? Number(loan.next_emi_date.slice(8, 10));
  return {
    ...loan,
    emis_paid: emisPaid,
    next_emi_date: nextMonthEmiDate(loan.next_emi_date, emiDay),
  };
}

/** The loan starts on `start_date || deliveryDate`; the first EMI is the company's next fixed date. */
export function buildLoan(
  base: { id: string; customer_id: string; scooty_id: string; created_at: string },
  input: NewLoanInput,
  deliveryDate: string
): Loan {
  const company = emiDayFor(input.company) ? input.company : LOAN_COMPANIES[0];
  const anchorDate = input.start_date || deliveryDate;
  return {
    ...base,
    company,
    emi_amount: Math.max(0, Math.round(input.emi_amount)),
    tenure_months: Math.max(1, Math.round(input.tenure_months)),
    emis_paid: 0,
    next_emi_date: firstEmiDateAfter(anchorDate, emiDayFor(company) ?? 1),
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
