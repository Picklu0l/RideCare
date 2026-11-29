import type { AppSettings, MessageTemplate, ReminderType } from "@/types/ridecare";
import { formatDisplayDate, isPlaceholderLink } from "@/lib/utils";
import { formatRupees } from "@/lib/loan";

export const DEFAULT_TEMPLATES: Omit<MessageTemplate, "updated_at">[] = [
  {
    type: "delivery_thanks",
    label: "Delivery Thank You",
    text_en:
      "Congratulations {customer_name}! Thank you for choosing {business_name} for your new {model}. Your 3 free services are scheduled at 1, 2, and 3 months (500 / 1000 / 1500 km). Ride safe!",
    text_bn:
      "অভিনন্দন {customer_name}! {business_name} থেকে আপনার নতুন {model} নেওয়ার জন্য ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। নিরাপদে যাত্রা করুন!",
  },
  {
    type: "google_review_delivery",
    label: "Google Review (After Delivery)",
    text_en:
      "Hello {customer_name}, we hope you are enjoying your new {model}! Please spare 30 seconds to share your delivery experience with {business_name} on Google: {google_review_link}",
    text_bn:
      "নমস্কার {customer_name}, আশা করি আপনার নতুন {model} নিয়ে ভালো অভিজ্ঞতা হচ্ছে! অনুগ্রহ করে {business_name} সম্পর্কে গুগলে আপনার মতামত জানান: {google_review_link}",
  },
  {
    type: "service_reminder_7d",
    label: "Free Service Reminder (7 Days Before)",
    text_en:
      "Reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} is due on {due_date}. Book your slot here: {booking_link}",
    text_bn:
      "{business_name} থেকে রিমাইন্ডার: আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আগামী {due_date} তারিখে নির্ধারিত। এখানে বুক করুন: {booking_link}",
  },
  {
    type: "service_due",
    label: "Free Service Due Today",
    text_en:
      "Hello {customer_name}, Free Service #{service_number} ({km_target} km) for your {model} is due today ({due_date}). Grace period is 10 days (till {grace_end_date}). Book now: {booking_link}",
    text_bn:
      "নমস্কার {customer_name}, আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত। ১০ দিনের গ্রেস পিরিয়ড ({grace_end_date} পর্যন্ত) রয়েছে। বুক করুন: {booking_link}",
  },
  {
    type: "service_grace_ending",
    label: "Service Grace Ending (Last Day)",
    text_en:
      "Urgent from {business_name}: Today ({grace_end_date}) is the LAST grace day for Free Service #{service_number} of your {model}. After today, free service becomes void and a Rs 100 charge applies. Book immediately: {booking_link}",
    text_bn:
      "{business_name} থেকে জরুরি বার্তা: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড আজ ({grace_end_date}) শেষ হচ্ছে। আজকের পর ফ্রি সার্ভিস বাতিল হয়ে ১০০ টাকা চার্জ প্রযোজ্য হবে। দ্রুত বুক করুন: {booking_link}",
  },
  {
    type: "service_void",
    label: "Service Void Notice (Rs 100 Charge)",
    text_en:
      "Notice from {business_name}: The 10-day grace period for Free Service #{service_number} of {model} has ended. Free service is now void and a Rs 100 service charge applies. Book your visit: {booking_link}",
    text_bn:
      "{business_name} থেকে বিজ্ঞপ্তি: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে। ফ্রি সার্ভিসটি বাতিল হয়েছে এবং এখন ১০০ টাকা সার্ভিস চার্জ প্রযোজ্য। সার্ভিস বুক করুন: {booking_link}",
  },
  {
    type: "service_feedback",
    label: "Service Feedback (Next Day)",
    text_en:
      "Hello {customer_name}, thank you for servicing your {model} at {business_name} yesterday. How is your ride feeling today? Reply to us if you need any further check.",
    text_bn:
      "নমস্কার {customer_name}, গতকাল {business_name}-এ আপনার {model} সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কোনো সমস্যা হলে আমাদের জানান।",
  },
  {
    type: "google_review_service",
    label: "Google Review (After Service)",
    text_en:
      "Hello {customer_name}, glad we could service your {model} at {business_name}! Please rate our service team on Google: {google_review_link}",
    text_bn:
      "নমস্কার {customer_name}, {business_name}-এ আপনার {model} সার্ভিস করতে পেরে আমরা আনন্দিত! অনুগ্রহ করে গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন: {google_review_link}",
  },
  {
    type: "booking_link",
    label: "Book Service Appointment",
    text_en:
      "Hello {customer_name}, keep your {model} running smoothly! Book your next service slot online with {business_name}: {booking_link}",
    text_bn:
      "নমস্কার {customer_name}, আপনার {model} ভালো রাখতে সময়মতো সার্ভিস করান! অনলাইনে বুক করুন: {booking_link}",
  },
  {
    type: "emi_reminder",
    label: "Loan EMI Reminder",
    text_en:
      "EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} is due on {emi_date}. Please keep your account funded to avoid late charges.",
    text_bn:
      "{business_name} থেকে EMI রিমাইন্ডার: আপনার {model}-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) {emi_date} তারিখে নির্ধারিত। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।",
  },
  {
    type: "birthday_wish",
    label: "Birthday Wish",
    text_en:
      "Happy Birthday {customer_name}! Wishing you joy, good health and many safe miles on your {model} from all of us at {business_name}.",
    text_bn:
      "শুভ জন্মদিন {customer_name}! {business_name}-এর পক্ষ থেকে আপনার সুস্বাস্থ্য, আনন্দ এবং আপনার {model}-এ নিরাপদ যাত্রার শুভেচ্ছা রইল।",
  },
  {
    type: "festival_wish",
    label: "Festival Wish",
    text_en:
      "Warm festive wishes to you and your family, {customer_name}! Ride safe and celebrate with joy — {business_name}.",
    text_bn:
      "নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! নিরাপদে যাত্রা করুন — {business_name}।",
  },
  {
    type: "service_completed",
    label: "Free Service Completed (next service follows)",
    text_en:
      "Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. Your next free service (#{next_service_number}) is due around {next_due_date} or at {next_km_target} km, whichever comes first. Ride safe — {business_name}.\nIf you enjoyed our service, please rate us on Google: {google_review_link}",
    text_bn:
      "ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। পরবর্তী ফ্রি সার্ভিস (#{next_service_number}) {next_due_date} নাগাদ অথবা {next_km_target} কিমি পূর্ণ হলে, যেটি আগে হয়। নিরাপদে যাত্রা করুন — {business_name}।\nআমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}",
  },
  {
    type: "service_completed_final",
    label: "Free Service Completed (last free service)",
    text_en:
      "Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. That was your last one, so all your free services are now completed. Thank you for riding with {business_name}; we are always here for your next service.\nIf you enjoyed our service, please rate us on Google: {google_review_link}",
    text_bn:
      "ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। এটিই ছিল শেষ ফ্রি সার্ভিস, তাই আপনার সব ফ্রি সার্ভিস এখন সম্পূর্ণ। {business_name}-এর সঙ্গে থাকার জন্য ধন্যবাদ; পরবর্তী সার্ভিসের জন্য আমরা সবসময় পাশে আছি।\nআমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}",
  },
];

/** Adds any built-in template missing from a stored list (older databases), keeping edits. */
export function mergeDefaultTemplates(
  stored: MessageTemplate[],
  nowIso: string
): MessageTemplate[] {
  const have = new Set(stored.map((t) => t.type));
  const missing = DEFAULT_TEMPLATES.filter((t) => !have.has(t.type)).map((t) => ({
    ...t,
    updated_at: nowIso,
  }));
  return missing.length > 0 ? [...stored, ...missing] : stored;
}

export type ReminderTone = "indigo" | "amber" | "rose" | "emerald" | "sky" | "violet" | "slate";
export type ReminderGroup = "delivery" | "service" | "emi" | "feedback" | "wishes";

export const REMINDER_TYPE_META: Record<
  ReminderType,
  { label: string; shortLabel: string; tone: ReminderTone; group: ReminderGroup }
> = {
  delivery_thanks: { label: "Delivery thank-you", shortLabel: "Thank-you", tone: "emerald", group: "delivery" },
  google_review_delivery: { label: "Google review (delivery)", shortLabel: "Review", tone: "violet", group: "feedback" },
  service_reminder_7d: { label: "Service in 7 days", shortLabel: "Service in 7d", tone: "sky", group: "service" },
  service_due: { label: "Service due today", shortLabel: "Service due", tone: "amber", group: "service" },
  service_grace_ending: { label: "Last grace day", shortLabel: "Last grace day", tone: "rose", group: "service" },
  service_void: { label: "Service void · ₹100", shortLabel: "Void ₹100", tone: "rose", group: "service" },
  service_feedback: { label: "Service feedback", shortLabel: "Feedback", tone: "emerald", group: "feedback" },
  google_review_service: { label: "Google review (service)", shortLabel: "Review", tone: "violet", group: "feedback" },
  booking_link: { label: "Booking link", shortLabel: "Booking link", tone: "indigo", group: "service" },
  emi_reminder: { label: "EMI reminder", shortLabel: "EMI", tone: "amber", group: "emi" },
  birthday_wish: { label: "Birthday wish", shortLabel: "Birthday", tone: "violet", group: "wishes" },
  festival_wish: { label: "Festival wish", shortLabel: "Festival", tone: "indigo", group: "wishes" },
  service_completed: { label: "Service completed", shortLabel: "Completed", tone: "emerald", group: "service" },
  service_completed_final: { label: "Free services completed", shortLabel: "All done", tone: "emerald", group: "service" },
};

export function getReminderMeta(type: string): {
  label: string;
  shortLabel: string;
  tone: ReminderTone;
  group: ReminderGroup;
} {
  if (type in REMINDER_TYPE_META) {
    return REMINDER_TYPE_META[type as ReminderType];
  }
  return { label: type, shortLabel: type, tone: "slate", group: "delivery" };
}

export interface TemplateContext {
  customer_name: string;
  model?: string;
  service_number?: number | string;
  km_target?: number | string;
  due_date?: string;
  grace_end_date?: string;
  emi_date?: string;
  company?: string;
  emi_amount?: number;
  emi_no?: number;
  tenure?: number;
  next_service_number?: number | string;
  next_km_target?: number | string;
  next_due_date?: string;
  settings: Pick<AppSettings, "business_name" | "google_review_link" | "booking_link">;
}

function ordinalEn(n: number): string {
  if (!Number.isInteger(n) || n < 1) return "";
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]}`;
}

function ordinalBn(n: number): string {
  if (!Number.isInteger(n) || n < 1) return "";
  const digits = String(n)
    .split("")
    .map((d) => BN_DIGITS[Number(d)] ?? d)
    .join("");
  const special: Record<number, string> = { 1: "ম", 2: "য়", 3: "য়", 4: "র্থ", 5: "ম", 6: "ষ্ঠ" };
  return `${digits}${special[n] ?? "তম"}`;
}

function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

function cleanMissingLinkPhrases(text: string, hasReview: boolean, hasBooking: boolean): string {
  let out = text;
  if (!hasBooking) {
    out = out
      .replace(/\s*(?:Book your slot here|Book now|Book immediately|Book your visit|Book your next service slot online with [^:]+):\s*(?=\.|$|\n)/gi, " Visit or call our showroom to book.")
      .replace(/\s*(?:এখানে বুক করুন|বুক করুন|দ্রুত বুক করুন|সার্ভিস বুক করুন|অনলাইনে বুক করুন):\s*(?=$|\n)/g, " শোরুমে যোগাযোগ করে বুক করুন।")
      .replace(/:\s*$/g, ".");
  }
  if (!hasReview) {
    out = out
      .replace(/\s*on Google:\s*$/i, " on Google!")
      .replace(/\s*গুগলে আপনার মতামত জানান:\s*$/g, " গুগলে আপনার মতামত জানান।")
      .replace(/\s*গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন:\s*$/g, " গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন।")
      .replace(/:\s*$/g, ".");
  }
  return out.replace(/[ \t]{2,}/g, " ").trim();
}

export function renderBilingualMessage(
  templates: MessageTemplate[],
  type: ReminderType,
  ctx: TemplateContext
): string {
  const found =
    templates.find((t) => t.type === type) ||
    DEFAULT_TEMPLATES.find((t) => t.type === type);

  if (!found) return "";

  const hasReview = !isPlaceholderLink(ctx.settings.google_review_link);
  const hasBooking = !isPlaceholderLink(ctx.settings.booking_link);

  const vars: Record<string, string> = {
    customer_name: ctx.customer_name,
    model: ctx.model || "Scooty",
    service_number: String(ctx.service_number ?? ""),
    km_target: String(ctx.km_target ?? ""),
    due_date: ctx.due_date ? formatDisplayDate(ctx.due_date) : "",
    grace_end_date: ctx.grace_end_date ? formatDisplayDate(ctx.grace_end_date) : "",
    emi_date: ctx.emi_date ? formatDisplayDate(ctx.emi_date) : "",
    company: ctx.company || "Finance",
    emi_amount: formatRupees(ctx.emi_amount ?? 0),
    emi_no: String(ctx.emi_no ?? ""),
    tenure: String(ctx.tenure ?? ""),
    service_ordinal: ordinalEn(Number(ctx.service_number)),
    service_ordinal_bn: ordinalBn(Number(ctx.service_number)),
    next_service_number: String(ctx.next_service_number ?? ""),
    next_km_target: ctx.next_km_target ? Number(ctx.next_km_target).toLocaleString("en-IN") : "",
    next_due_date: ctx.next_due_date ? formatDisplayDate(ctx.next_due_date) : "",
    business_name: ctx.settings.business_name || "RideCare Motors",
    google_review_link: hasReview ? ctx.settings.google_review_link.trim() : "",
    booking_link: hasBooking ? ctx.settings.booking_link.trim() : "",
  };

  const prepare = (text: string) =>
    !hasReview && type.startsWith("service_completed")
      ? text
          .split("\n")
          .filter((line) => !line.includes("{google_review_link}"))
          .join("\n")
          .trim()
      : text;
  const en = cleanMissingLinkPhrases(interpolate(prepare(found.text_en), vars), hasReview, hasBooking);
  const bn = cleanMissingLinkPhrases(interpolate(prepare(found.text_bn), vars), hasReview, hasBooking);

  return bn ? `${en}\n\nবাংলা:\n${bn}` : en;
}

export function splitBilingualMessage(messageText: string): { en: string; bn: string } {
  const marker = /\n+বাংলা:\n*/;
  const parts = messageText.split(marker);
  if (parts.length >= 2) {
    return {
      en: parts[0].trim(),
      bn: parts.slice(1).join("\n").trim(),
    };
  }
  return { en: messageText.trim(), bn: "" };
}

export function joinBilingualMessage(en: string, bn: string): string {
  const cleanEn = en.trim();
  const cleanBn = bn.trim();
  if (!cleanBn) return cleanEn;
  if (!cleanEn) return `বাংলা:\n${cleanBn}`;
  return `${cleanEn}\n\nবাংলা:\n${cleanBn}`;
}

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const toBnNumber = (n: number) =>
  String(n)
    .split("")
    .map((d) => BN_DIGITS[Number(d)] ?? d)
    .join("");

/** Joins several same-day reminders for one person into one English + বাংলা message. */
export function buildCombinedMessage(
  customerName: string,
  businessName: string,
  messages: string[]
): string {
  const escaped = customerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const enGreeting = new RegExp(`^(Hello|Hi|Dear) ${escaped}[,!]\\s*`);
  const bnGreeting = new RegExp(`^নমস্কার ${escaped}[,!]\\s*`);
  const upperFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const parts = messages.map(splitBilingualMessage).map((p) => ({
    en: upperFirst(p.en.replace(enGreeting, "")),
    bn: p.bn.replace(bnGreeting, ""),
  }));
  const en = [
    `Hello ${customerName}, ${parts.length} updates from ${businessName}:`,
    ...parts.map((p, i) => `${i + 1}. ${p.en}`),
  ].join("\n\n");
  const bn = [
    `নমস্কার ${customerName}, ${businessName} থেকে ${toBnNumber(parts.length)}টি বার্তা:`,
    ...parts.map((p, i) => `${toBnNumber(i + 1)}. ${p.bn || p.en}`),
  ].join("\n\n");
  return `${en}\n\nবাংলা:\n${bn}`;
}
