import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Returns today's date in YYYY-MM-DD using IST (Asia/Kolkata) by default
 * so server cron & client views stay aligned for Indian showroom operations.
 */
const isoDateFormatters = new Map<string, Intl.DateTimeFormat>();

function isoDateFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = isoDateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    isoDateFormatters.set(timeZone, formatter);
  }
  return formatter;
}

export function todayISO(timeZone = "Asia/Kolkata"): string {
  return isoDateFormatter(timeZone).format(new Date());
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function toISODate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseISODate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toISODate(dt);
}

/**
 * Adds months while clamping end-of-month dates (e.g., Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsSafe(dateStr: string, months: number): string {
  const dt = parseISODate(dateStr);
  const targetDay = dt.getUTCDate();
  dt.setUTCDate(1);
  dt.setUTCMonth(dt.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(targetDay, lastDay));
  return toISODate(dt);
}

export function nextMonthlyDateForDay(fromDateStr: string, emiDay: number): string {
  const base = parseISODate(fromDateStr);
  const y = base.getUTCFullYear();
  const m = base.getUTCMonth();
  const lastDayCurrent = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const candidateCurrent = toISODate(new Date(Date.UTC(y, m, Math.min(emiDay, lastDayCurrent))));
  if (candidateCurrent >= fromDateStr) {
    return candidateCurrent;
  }
  const nextMonth = new Date(Date.UTC(y, m + 1, 1));
  const ny = nextMonth.getUTCFullYear();
  const nm = nextMonth.getUTCMonth();
  const lastDayNext = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return toISODate(new Date(Date.UTC(ny, nm, Math.min(emiDay, lastDayNext))));
}

export function daysBetween(fromDateStr: string, toDateStr: string): number {
  const msPerDay = 86_400_000;
  const from = parseISODate(fromDateStr).getTime();
  const to = parseISODate(toDateStr).getTime();
  return Math.round((to - from) / msPerDay);
}

const displayDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const shortDateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

export function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  return displayDateFormatter.format(parseISODate(dateStr));
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  return shortDateFormatter.format(parseISODate(dateStr));
}

export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const clean = normalizeIndianPhone(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export function buildSmsUrl(phone: string, text: string): string {
  const clean = phone.replace(/[^\d+]/g, "");
  return `sms:${clean}?body=${encodeURIComponent(text)}`;
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** The calendar date (Asia/Kolkata) on which an ISO timestamp falls. */
export function dateInIndia(iso: string, timeZone = "Asia/Kolkata"): string {
  return isoDateFormatter(timeZone).format(new Date(iso));
}
