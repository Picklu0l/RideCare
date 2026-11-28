import type { AppSettings, MessageTemplate, ReminderType } from "@/types/ridecare";
import { formatDisplayDate } from "@/lib/utils";
import { formatRupees } from "@/lib/loan";

export const DEFAULT_TEMPLATES: Omit<MessageTemplate, "updated_at">[] = [
  {
    type: "delivery_thanks",
    label: "Delivery Thank You",
    text_en:
      "Congratulations {customer_name}! Thank you for choosing {business_name} for your new {model} ({reg_no}). Your 3 free services are scheduled at 1, 2, and 3 months (500 / 1000 / 1500 km). Ride safe!",
    text_bn:
      "অভিনন্দন {customer_name}! {business_name} থেকে আপনার নতুন {model} ({reg_no}) নেওয়ার জন্য ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। নিরাপদে যাত্রা করুন!",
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
      "Reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} ({reg_no}) is due on {due_date}. Book your slot here: {booking_link}",
    text_bn:
      "{business_name} থেকে রিমাইন্ডার: আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আগামী {due_date} তারিখে নির্ধারিত। এখানে বুক করুন: {booking_link}",
  },
  {
    type: "service_due",
    label: "Free Service Due Today",
    text_en:
      "Hello {customer_name}, Free Service #{service_number} ({km_target} km) for your {model} ({reg_no}) is due today ({due_date}). Grace period is 10 days (till {grace_end_date}). Book now: {booking_link}",
    text_bn:
      "নমস্কার {customer_name}, আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত। ১০ দিনের গ্রেস পিরিয়ড ({grace_end_date} পর্যন্ত) রয়েছে। বুক করুন: {booking_link}",
  },
  {
    type: "service_grace_ending",
    label: "Service Grace Ending (Last Day)",
    text_en:
      "Urgent from {business_name}: Today ({grace_end_date}) is the LAST grace day for Free Service #{service_number} of your {model} ({reg_no}). After today, free service becomes void and a Rs 100 charge applies. Book immediately: {booking_link}",
    text_bn:
      "{business_name} থেকে জরুরি বার্তা: আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড আজ ({grace_end_date}) শেষ হচ্ছে। আজকের পর ফ্রি সার্ভিস বাতিল হয়ে ১০০ টাকা চার্জ প্রযোজ্য হবে। দ্রুত বুক করুন: {booking_link}",
  },
  {
    type: "service_void",
    label: "Service Void Notice (Rs 100 Charge)",
    text_en:
      "Notice from {business_name}: The 10-day grace period for Free Service #{service_number} of {model} ({reg_no}) has ended. Free service is now void and a Rs 100 service charge applies. Book your visit: {booking_link}",
    text_bn:
      "{business_name} থেকে বিজ্ঞপ্তি: আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে। ফ্রি সার্ভিসটি বাতিল হয়েছে এবং এখন ১০০ টাকা সার্ভিস চার্জ প্রযোজ্য। সার্ভিস বুক করুন: {booking_link}",
  },
  {
    type: "service_feedback",
    label: "Service Feedback (Next Day)",
    text_en:
      "Hello {customer_name}, thank you for servicing your {model} ({reg_no}) at {business_name} yesterday. How is your ride feeling today? Reply to us if you need any further check.",
    text_bn:
      "নমস্কার {customer_name}, গতকাল {business_name}-এ আপনার {model} ({reg_no}) সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কোনো সমস্যা হলে আমাদের জানান।",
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
      "Hello {customer_name}, keep your {model} ({reg_no}) running smoothly! Book your next service slot online with {business_name}: {booking_link}",
    text_bn:
      "নমস্কার {customer_name}, আপনার {model} ({reg_no}) ভালো রাখতে সময়মতো সার্ভিস করান! অনলাইনে বুক করুন: {booking_link}",
  },
  {
    type: "emi_3d",
    label: "Loan EMI Reminder (3 Days Before)",
    text_en:
      "EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} ({reg_no}) is coming up in 3 days on {emi_date}. Please keep your account funded to avoid late charges.",
    text_bn:
      "{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) আগামী ৩ দিনের মধ্যে {emi_date} তারিখে রয়েছে। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।",
  },
  {
    type: "emi_1d",
    label: "Loan EMI Reminder (1 Day Before)",
    text_en:
      "EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} ({reg_no}) is due tomorrow ({emi_date}). Please ensure sufficient balance.",
    text_bn:
      "{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) আগামীকাল ({emi_date})। অনুগ্রহ করে অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স রাখুন।",
  },
  {
    type: "emi_due",
    label: "Loan EMI Due Today",
    text_en:
      "Hello {customer_name}, your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} ({reg_no}) is due today ({emi_date}). Thank you!",
    text_bn:
      "নমস্কার {customer_name}, আপনার {model} ({reg_no})-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) আজ ({emi_date}) নির্ধারিত। ধন্যবাদ!",
  },
];

export type ReminderTone = "indigo" | "amber" | "rose" | "emerald" | "sky" | "violet" | "slate";
export type ReminderGroup = "delivery" | "service" | "emi" | "feedback";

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
  emi_3d: { label: "EMI in 3 days", shortLabel: "EMI in 3d", tone: "amber", group: "emi" },
  emi_1d: { label: "EMI tomorrow", shortLabel: "EMI tomorrow", tone: "amber", group: "emi" },
  emi_due: { label: "EMI due today", shortLabel: "EMI today", tone: "rose", group: "emi" },
};

export interface TemplateContext {
  customer_name: string;
  model?: string;
  reg_no?: string;
  service_number?: number | string;
  km_target?: number | string;
  due_date?: string;
  grace_end_date?: string;
  emi_date?: string;
  company?: string;
  emi_amount?: number;
  emi_no?: number;
  tenure?: number;
  settings: Pick<AppSettings, "business_name" | "google_review_link" | "booking_link">;
}

function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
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

  const vars: Record<string, string> = {
    customer_name: ctx.customer_name,
    model: ctx.model || "Scooty",
    reg_no: ctx.reg_no?.trim() || "New Registration",
    service_number: String(ctx.service_number ?? ""),
    km_target: String(ctx.km_target ?? ""),
    due_date: ctx.due_date ? formatDisplayDate(ctx.due_date) : "",
    grace_end_date: ctx.grace_end_date ? formatDisplayDate(ctx.grace_end_date) : "",
    emi_date: ctx.emi_date ? formatDisplayDate(ctx.emi_date) : "",
    company: ctx.company || "Finance",
    emi_amount: formatRupees(ctx.emi_amount ?? 0),
    emi_no: String(ctx.emi_no ?? ""),
    tenure: String(ctx.tenure ?? ""),
    business_name: ctx.settings.business_name || "RideCare Motors",
    google_review_link: ctx.settings.google_review_link || "https://g.page/review",
    booking_link: ctx.settings.booking_link || "https://ridecare.example.com/book",
  };

  const en = interpolate(found.text_en, vars).trim();
  const bn = interpolate(found.text_bn, vars).trim();

  return `${en}\n\nবাংলা:\n${bn}`;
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
