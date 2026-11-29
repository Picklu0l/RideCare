"use client";

import React from "react";
import { Input, Label } from "@/components/ui/input";
import { FINANCE_COMPANIES } from "@/lib/config";
import {
  DEFAULT_TENURE_MONTHS,
  defaultFirstEmiDate,
  emiDayFromDate,
  emiScheduleFrom,
  formatRupees,
  isValidIsoDate,
} from "@/lib/loan";
import { cn, formatDisplayDate } from "@/lib/utils";
import type { NewLoanInput } from "@/types/ridecare";

export interface LoanFormState {
  company: string;
  amount: string;
  tenure: string;
  start_date?: string;
  // Undefined means "use the company rule"; set when the owner picks a date.
  first_emi_date?: string;
}

export function initialLoanForm(startDate?: string): LoanFormState {
  return {
    company: FINANCE_COMPANIES[0].name,
    amount: "",
    tenure: String(DEFAULT_TENURE_MONTHS),
    start_date: startDate,
  };
}

export function validateLoanForm(form: LoanFormState, anchorDate?: string): string | null {
  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount <= 0) return "Enter the EMI amount in rupees.";
  const tenure = Number(form.tenure);
  if (!Number.isInteger(tenure) || tenure < 1 || tenure > 120) {
    return "Tenure must be a whole number of months (1 to 120).";
  }
  if (form.first_emi_date) {
    if (!isValidIsoDate(form.first_emi_date)) return "Pick a valid first EMI date.";
    const anchor = form.start_date || anchorDate;
    if (anchor && form.first_emi_date <= anchor) {
      return "The first EMI date must fall after the delivery / loan start date.";
    }
  }
  return null;
}

export function loanFormToInput(form: LoanFormState): NewLoanInput {
  return {
    company: form.company,
    emi_amount: Number(form.amount),
    tenure_months: Number(form.tenure),
    ...(form.start_date ? { start_date: form.start_date } : {}),
    ...(form.first_emi_date ? { first_emi_date: form.first_emi_date } : {}),
  };
}

function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return "th";
  return ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10] ?? "th";
}

export function LoanFields({
  idPrefix,
  value,
  onChange,
  showStartDate,
  anchorDate,
}: {
  idPrefix: string;
  value: LoanFormState;
  onChange: (next: LoanFormState) => void;
  showStartDate?: boolean;
  /** Delivery date used for the company-rule first EMI when there is no loan start date field. */
  anchorDate?: string;
}) {
  const set = <K extends keyof LoanFormState>(key: K, v: LoanFormState[K]) =>
    onChange({ ...value, [key]: v });
  const emiDay = FINANCE_COMPANIES.find((c) => c.name === value.company)?.emiDay;
  const amount = Number(value.amount);
  const anchor = value.start_date || anchorDate;
  const ruleDate = anchor ? defaultFirstEmiDate(value.company, anchor) : "";
  const firstEmi = value.first_emi_date || ruleDate;
  const overridden = !!value.first_emi_date && value.first_emi_date !== ruleDate;
  const tenure = Number(value.tenure);
  const schedule =
    isValidIsoDate(firstEmi) && Number.isInteger(tenure) && tenure >= 1 && tenure <= 120
      ? emiScheduleFrom(firstEmi, tenure)
      : [];

  return (
    <div className="mt-3.5 space-y-3.5">
      <div>
        <Label>Finance company</Label>
        <div
          role="radiogroup"
          aria-label="Finance company"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {FINANCE_COMPANIES.map(({ name, emiDay: day }) => {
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
                <span className="ml-1.5 text-xs font-medium opacity-75">
                  EMI on the {day}
                  {ordinal(day)}
                </span>
              </button>
            );
          })}
        </div>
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
      </div>

      {showStartDate && (
        <div>
          <Label htmlFor={`${idPrefix}-start`}>Loan start date</Label>
          <Input
            id={`${idPrefix}-start`}
            type="date"
            value={value.start_date || ""}
            onChange={(e) => set("start_date", e.target.value)}
          />
        </div>
      )}

      <div>
        <Label htmlFor={`${idPrefix}-first-emi`}>First EMI date</Label>
        <div className="flex items-center gap-2">
          <Input
            id={`${idPrefix}-first-emi`}
            type="date"
            value={firstEmi}
            onChange={(e) => set("first_emi_date", e.target.value || undefined)}
          />
          {overridden && (
            <button
              type="button"
              onClick={() => set("first_emi_date", undefined)}
              className="h-11 shrink-0 cursor-pointer rounded-xl px-3 text-xs font-semibold text-brand hover:bg-brand-soft"
            >
              Use {emiDay}
              {emiDay ? ordinal(emiDay) : ""} rule
            </button>
          )}
        </div>
        <p className="mt-1.5 text-[11.5px] text-muted">
          {overridden
            ? "Your date. Every later EMI falls on the same day each month."
            : `Filled from the company rule${emiDay ? ` (the ${emiDay}${ordinal(emiDay)})` : ""}. Change it to pick another date.`}
        </p>
      </div>

      <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
        {amount > 0 ? `${formatRupees(amount)} a month` : "EMI"}
        {schedule.length > 0
          ? `, from ${formatDisplayDate(schedule[0])} on day ${emiDayFromDate(schedule[0])} of every month (short months use their last day). The final EMI, number ${schedule.length}, is on ${formatDisplayDate(schedule[schedule.length - 1])}, when the loan closes automatically.`
          : "."}{" "}
        One reminder goes out 3 days before each EMI date.
      </p>
    </div>
  );
}
