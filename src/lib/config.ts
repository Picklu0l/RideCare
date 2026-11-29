export const FINANCE_COMPANIES = [
  { name: "Bajaj Finance", emiDay: 1 },
  { name: "Akasa Finance", emiDay: 5 },
] as const;

/** One EMI reminder per instalment, this many days before the EMI date. */
export const EMI_REMINDER_DAYS_BEFORE = 3;
