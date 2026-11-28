"use client";

import React from "react";
import { Input, Label } from "@/components/ui/input";
import {
  DEFAULT_TENURE_MONTHS,
  LOAN_COMPANIES,
  OTHER_COMPANY,
  defaultNextEmiDate,
  formatRupees,
} from "@/lib/loan";
import { cn, formatDisplayDate } from "@/lib/utils";
import type { NewLoanInput } from "@/types/ridecare";

export interface LoanFormState {
  company: string;
  otherCompany: string;
  amount: string;
  tenure: string;
  startDate: string;
  nextEmiDate: string;
  paid: string;
  startTouched: boolean;
  nextTouched: boolean;
}

export function initialLoanForm(startDate: string): LoanFormState {
  return {
    company: LOAN_COMPANIES[0],
    otherCompany: "",
    amount: "",
    tenure: String(DEFAULT_TENURE_MONTHS),
    startDate,
    nextEmiDate: defaultNextEmiDate(startDate),
    paid: "0",
    startTouched: false,
    nextTouched: false,
  };
}

export function withStartDate(form: LoanFormState, startDate: string, touched: boolean): LoanFormState {
  return {
    ...form,
    startDate,
    startTouched: form.startTouched || touched,
    nextEmiDate: form.nextTouched || !startDate ? form.nextEmiDate : defaultNextEmiDate(startDate),
  };
}

export function validateLoanForm(form: LoanFormState, requirePaidBelowTenure = true): string | null {
  const company = form.company === OTHER_COMPANY ? form.otherCompany.trim() : form.company;
  if (!company) return "Type the finance company name.";
  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount <= 0) return "Enter the EMI amount in rupees.";
  const tenure = Number(form.tenure);
  if (!Number.isInteger(tenure) || tenure < 1 || tenure > 120) {
    return "Tenure must be a whole number of months (1 to 120).";
  }
  if (!form.startDate) return "Add the loan start date.";
  if (!form.nextEmiDate) return "Add the next EMI date.";
  const paid = Number(form.paid || 0);
  if (!Number.isInteger(paid) || paid < 0) return "EMIs already paid must be 0 or more.";
  if (requirePaidBelowTenure && paid >= tenure) {
    return "Paid EMIs must be fewer than the tenure, or the loan is already closed.";
  }
  return null;
}

export function loanFormToInput(form: LoanFormState): NewLoanInput {
  return {
    company: form.company === OTHER_COMPANY ? form.otherCompany.trim() : form.company,
    emi_amount: Number(form.amount),
    tenure_months: Number(form.tenure),
    start_date: form.startDate,
    next_emi_date: form.nextEmiDate,
    emis_paid: Number(form.paid || 0),
  };
}

export function LoanFields({
  idPrefix,
  value,
  onChange,
  showPaid = false,
}: {
  idPrefix: string;
  value: LoanFormState;
  onChange: (next: LoanFormState) => void;
  showPaid?: boolean;
}) {
  const set = <K extends keyof LoanFormState>(key: K, v: LoanFormState[K]) =>
    onChange({ ...value, [key]: v });
  const emiDay = Number(value.nextEmiDate.slice(8, 10));
  const amount = Number(value.amount);

  return (
    <div className="mt-3.5 space-y-3.5">
      <div>
        <Label>Finance company</Label>
        <div
          role="radiogroup"
          aria-label="Finance company"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {[...LOAN_COMPANIES, OTHER_COMPANY].map((name) => {
            const active = value.company === name;
            return (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set("company", name)}
                className={cn(
                  "h-11 cursor-pointer rounded-xl border px-3 text-sm font-semibold transition-colors",
                  active
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2"
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
        {value.company === OTHER_COMPANY && (
          <Input
            id={`${idPrefix}-other`}
            className="mt-2"
            value={value.otherCompany}
            onChange={(e) => set("otherCompany", e.target.value)}
            placeholder="Type the finance company"
            aria-label="Other finance company"
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${idPrefix}-amount`}>EMI amount (₹ per month)</Label>
          <Input
            id={`${idPrefix}-amount`}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={value.amount}
            onChange={(e) => set("amount", e.target.value)}
            placeholder="e.g. 3500"
            required
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-tenure`}>Tenure (months)</Label>
          <Input
            id={`${idPrefix}-tenure`}
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            step={1}
            value={value.tenure}
            onChange={(e) => set("tenure", e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-start`}>Loan start date</Label>
          <Input
            id={`${idPrefix}-start`}
            type="date"
            value={value.startDate}
            onChange={(e) => onChange(withStartDate(value, e.target.value, true))}
            required
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-next`}>Next EMI date</Label>
          <Input
            id={`${idPrefix}-next`}
            type="date"
            value={value.nextEmiDate}
            onChange={(e) => onChange({ ...value, nextEmiDate: e.target.value, nextTouched: true })}
            required
          />
        </div>
        {showPaid && (
          <div className="sm:col-span-2">
            <Label htmlFor={`${idPrefix}-paid`}>EMIs already paid</Label>
            <Input
              id={`${idPrefix}-paid`}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={value.paid}
              onChange={(e) => set("paid", e.target.value)}
            />
          </div>
        )}
      </div>

      <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
        {amount > 0 ? `${formatRupees(amount)} a month` : "EMI"}
        {emiDay ? `, due on the ${emiDay}${ordinal(emiDay)} of each month` : ""}
        {value.nextEmiDate ? `. Next EMI ${formatDisplayDate(value.nextEmiDate)}.` : "."} Each EMI date that
        passes counts one EMI as paid; at the last EMI the loan closes and reminders stop.
      </p>
    </div>
  );
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th";
}
