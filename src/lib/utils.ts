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
  if (digits.startsWith("910") && digits.length === 13) return `91${digits.slice(3)}`;
  if (digits.startsWith("0091") && digits.length === 14) return digits.slice(2);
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

/**
 * Generates a deterministic RFC-4122-shaped UUID from an arbitrary string key
 * so concurrent maintenance or wish-scheduling runs deduplicate cleanly in Postgres.
 */
export function deterministicUuid(seed: string): string {
  const hashes = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    for (let h = 0; h < 4; h += 1) {
      hashes[h] = Math.imul(hashes[h] ^ (ch + h * 31), 0x01000193) >>> 0;
    }
  }
  const bytes = new Uint8Array(16);
  for (let h = 0; h < 4; h += 1) {
    const v = hashes[h];
    bytes[h * 4] = (v >>> 24) & 0xff;
    bytes[h * 4 + 1] = (v >>> 16) & 0xff;
    bytes[h * 4 + 2] = (v >>> 8) & 0xff;
    bytes[h * 4 + 3] = v & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/** The calendar date (Asia/Kolkata) on which an ISO timestamp falls. */
export function dateInIndia(iso: string, timeZone = "Asia/Kolkata"): string {
  return isoDateFormatter(timeZone).format(new Date(iso));
}

export function isPlaceholderLink(url: string | null | undefined): boolean {
  const clean = (url || "").trim().toLowerCase();
  if (!clean) return true;
  return (
    clean.includes("example.com") ||
    clean === "https://g.page/r/ridecare-motors/review" ||
    clean === "https://g.page/review"
  );
}

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return true;
  return (
    clean === "ridecare.motors@gmail.com" ||
    clean.endsWith("@example.com") ||
    clean.endsWith("@ridecare.example")
  );
}

export function effectiveSenderEmail(
  senderEmail: string | null | undefined,
  fallbackEmail?: string | null | undefined
): string {
  const clean = (senderEmail || "").trim();
  if (clean && !isPlaceholderEmail(clean)) return clean;
  const fallback = (fallbackEmail || "").trim();
  return fallback && !isPlaceholderEmail(fallback) ? fallback : "";
}

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXTENDED = "^{}\\[~]|€\f";

/**
 * Estimates how an SMS body is billed. Text that is not fully GSM-7 (any Bengali or emoji) goes as
 * UCS-2: 70 characters in one part, 67 per part when split, with an emoji counting as 2 (or 3 with a
 * variation selector).
 */
export function estimateSms(text: string): { encoding: "GSM-7" | "UCS-2"; units: number; parts: number } {
  let gsmUnits = 0;
  let gsm = true;
  for (const ch of text) {
    if (GSM7_BASIC.includes(ch)) gsmUnits += 1;
    else if (GSM7_EXTENDED.includes(ch)) gsmUnits += 2;
    else {
      gsm = false;
      break;
    }
  }
  if (gsm) {
    return { encoding: "GSM-7", units: gsmUnits, parts: gsmUnits <= 160 ? 1 : Math.ceil(gsmUnits / 153) };
  }
  const units = text.length;
  return { encoding: "UCS-2", units, parts: units <= 70 ? 1 : Math.ceil(units / 67) };
}
