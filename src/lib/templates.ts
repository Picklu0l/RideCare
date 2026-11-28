import type { AppSettings, MessageTemplate, ReminderType } from "@/types/ridecare";
import { formatDisplayDate } from "@/lib/utils";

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
      "EMI Reminder from {business_name}: Your {company} loan EMI for {model} ({reg_no}) is coming up in 3 days on {emi_date}. Please keep your account funded to avoid late charges.",
    text_bn:
      "{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের EMI আগামী ৩ দিনের মধ্যে {emi_date} তারিখে রয়েছে। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।",
  },
  {
    type: "emi_1d",
    label: "Loan EMI Reminder (1 Day Before)",
    text_en:
      "EMI Reminder from {business_name}: Your {company} loan EMI for {model} ({reg_no}) is due tomorrow ({emi_date}). Please ensure sufficient balance.",
    text_bn:
      "{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের EMI আগামীকাল ({emi_date})। অনুগ্রহ করে অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স রাখুন।",
  },
  {
    type: "emi_due",
    label: "Loan EMI Due Today",
    text_en:
      "Hello {customer_name}, your {company} loan EMI for {model} ({reg_no}) is due today ({emi_date}). Thank you!",
    text_bn:
      "নমস্কার {customer_name}, আপনার {model} ({reg_no})-এর {company} লোনের EMI আজ ({emi_date}) নির্ধারিত। ধন্যবাদ!",
  },
];

export const REMINDER_TYPE_META: Record<
  ReminderType,
  { label: string; shortLabel: string; tone: "teal" | "amber" | "rose" | "indigo" | "slate" }
> = {
  delivery_thanks: { label: "Delivery Thank You", shortLabel: "Welcome", tone: "teal" },
  google_review_delivery: { label: "Google Review (Delivery)", shortLabel: "Review", tone: "indigo" },
  service_reminder_7d: { label: "Service in 7 Days", shortLabel: "Service -7d", tone: "teal" },
  service_due: { label: "Service Due Today", shortLabel: "Service Due", tone: "amber" },
  service_grace_ending: { label: "Grace Period Ending", shortLabel: "Last Grace Day", tone: "rose" },
  service_void: { label: "Service Void (Rs 100)", shortLabel: "Void Rs 100", tone: "rose" },
  service_feedback: { label: "Service Feedback", shortLabel: "Feedback", tone: "teal" },
  google_review_service: { label: "Google Review (Service)", shortLabel: "Review", tone: "indigo" },
  booking_link: { label: "Book Appointment", shortLabel: "Booking Link", tone: "slate" },
  emi_3d: { label: "EMI in 3 Days", shortLabel: "EMI -3d", tone: "amber" },
  emi_1d: { label: "EMI Tomorrow", shortLabel: "EMI -1d", tone: "amber" },
  emi_due: { label: "EMI Due Today", shortLabel: "EMI Due", tone: "rose" },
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
