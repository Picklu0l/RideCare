import type { AppSettings, MessageTemplate, ReminderType } from "@/types/ridecare";
import { formatDisplayDate, isPlaceholderLink } from "@/lib/utils";
import { formatRupees } from "@/lib/loan";
import { LEGACY_TEMPLATE_TEXTS } from "@/lib/legacy-templates";

export const DEFAULT_TEMPLATES: Omit<MessageTemplate, "updated_at">[] = [
  {
    type: "delivery_thanks",
    label: "Delivery Thank You",
    text_en:
      "Congratulations {customer_name}! 🎉 Thank you for choosing {business_name} for your new {model} 🛵. Your 3 free services are planned at 1, 2 and 3 months (500 / 1000 / 1500 km). Happy and safe riding!",
    text_bn:
      "অভিনন্দন {customer_name}! 🎉 {business_name} থেকে আপনার নতুন {model} 🛵 নেওয়ার জন্য অনেক ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। আনন্দে ও নিরাপদে চালান!",
  },
  {
    type: "google_review_delivery",
    label: "Google Review (After Delivery)",
    text_en:
      "Hi {customer_name} 😊 We hope you are enjoying your new {model}! If you can spare 30 seconds, your delivery experience with {business_name} would mean a lot to us ⭐\nPlease rate us on Google: {google_review_link}",
    text_bn:
      "নমস্কার {customer_name} 😊 আশা করি আপনার নতুন {model} নিয়ে ভালো অভিজ্ঞতা হচ্ছে! ৩০ সেকেন্ড সময় হলে {business_name} সম্পর্কে আপনার অভিজ্ঞতা জানালে আমরা খুব খুশি হব ⭐\nগুগলে আমাদের রেটিং দিন: {google_review_link}",
  },
  {
    type: "service_reminder_7d",
    label: "Free Service Reminder (7 Days Before)",
    text_en:
      "Hi {customer_name} 😊 A friendly reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} is due on {due_date} 📅\nBook your slot here: {booking_link}",
    text_bn:
      "নমস্কার {customer_name} 🙏 {business_name} থেকে একটি ছোট্ট মনে করিয়ে দেওয়া: আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) {due_date} তারিখে নির্ধারিত 📅\nএখানে বুক করুন: {booking_link}",
  },
  {
    type: "service_due",
    label: "Free Service Due Today",
    text_en:
      "Hi {customer_name} 😊 Free Service #{service_number} ({km_target} km) for your {model} is due today ({due_date}) 🔧 No rush, you have a 10-day grace period until {grace_end_date}.\nBook your slot here: {booking_link}",
    text_bn:
      "নমস্কার {customer_name} 🙏 আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত 🔧 চিন্তার কিছু নেই, {grace_end_date} পর্যন্ত ১০ দিনের গ্রেস পিরিয়ড রয়েছে।\nএখানে বুক করুন: {booking_link}",
  },
  {
    type: "service_grace_ending",
    label: "Service Grace Ending (Last Day)",
    text_en:
      "Hi {customer_name} 🙏 A gentle reminder from {business_name}: today ({grace_end_date}) is the last day of the grace period for Free Service #{service_number} of your {model} 🔧 After today the free service ends and a ₹100 service charge applies, so we would love to see you today.\nBook your slot here: {booking_link}",
    text_bn:
      "নমস্কার {customer_name} 🙏 {business_name} থেকে একটু মনে করিয়ে দিচ্ছি: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর গ্রেস পিরিয়ডের আজ ({grace_end_date}) শেষ দিন 🔧 আজকের পর ফ্রি সার্ভিস শেষ হবে এবং ₹১০০ সার্ভিস চার্জ প্রযোজ্য হবে। আজই আসতে পারলে আমরা খুশি হব।\nএখানে বুক করুন: {booking_link}",
  },
  {
    type: "service_void",
    label: "Service Void Notice (Rs 100 Charge)",
    text_en:
      "Hi {customer_name} 🙏 A note from {business_name}: the 10-day grace period for Free Service #{service_number} of your {model} has ended, so this visit now carries a ₹100 service charge. We are always happy to look after your ride 🛵\nBook your visit here: {booking_link}",
    text_bn:
      "নমস্কার {customer_name} 🙏 {business_name} থেকে জানাই: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে, তাই এখন সার্ভিসে ₹১০০ চার্জ প্রযোজ্য। তবুও আপনার স্কুটির যত্ন নিতে আমরা সবসময় খুশি 🛵\nসার্ভিস বুক করুন: {booking_link}",
  },
  {
    type: "service_feedback",
    label: "Service Feedback (Next Day)",
    text_en:
      "Hi {customer_name} 😊 Thank you for servicing your {model} with {business_name} yesterday. How is your ride feeling today? If you notice anything, just reply and we will happily check it 🔧",
    text_bn:
      "নমস্কার {customer_name} 😊 গতকাল {business_name}-এ আপনার {model} সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কিছু মনে হলে শুধু আমাদের জানান, আমরা খুশি হয়ে দেখে দেব 🔧",
  },
  {
    type: "google_review_service",
    label: "Google Review (After Service)",
    text_en:
      "Hi {customer_name} 😊 It was a pleasure servicing your {model} at {business_name}! If you were happy with us, a quick rating would mean a lot ⭐\nPlease rate us on Google: {google_review_link}",
    text_bn:
      "নমস্কার {customer_name} 😊 {business_name}-এ আপনার {model} সার্ভিস করতে পেরে আমরা আনন্দিত! আমাদের কাজ ভালো লাগলে একটি ছোট্ট রেটিং আমাদের কাছে অনেক মূল্যবান ⭐\nগুগলে আমাদের রেটিং দিন: {google_review_link}",
  },
  {
    type: "booking_link",
    label: "Book Service Appointment",
    text_en:
      "Hi {customer_name} 😊 Keep your {model} running smoothly! You can book your next service with {business_name} whenever it suits you 🔧\nBook here: {booking_link}",
    text_bn:
      "নমস্কার {customer_name} 😊 আপনার {model} সবসময় ভালো রাখতে সময়মতো সার্ভিস করান 🔧 আপনার সুবিধামতো সময়ে বুক করতে পারেন।\nএখানে বুক করুন: {booking_link}",
  },
  {
    type: "emi_reminder",
    label: "Loan EMI Reminder",
    text_en:
      "Hi {customer_name} 🙏 A friendly note from {business_name}: your {company} EMI of {emi_amount} (EMI {emi_no} of {tenure}) for your {model} is due on {emi_date} 📅 Please keep your account ready. Thank you!",
    text_bn:
      "নমস্কার {customer_name} 🙏 {business_name} থেকে একটি ছোট্ট মনে করিয়ে দেওয়া: আপনার {model}-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) {emi_date} তারিখে নির্ধারিত 📅 অনুগ্রহ করে অ্যাকাউন্টে প্রয়োজনীয় ব্যালেন্স রাখবেন। ধন্যবাদ!",
  },
  {
    type: "birthday_wish",
    label: "Birthday Wish",
    text_en:
      "Happy Birthday {customer_name}! 🎂 Wishing you joy, good health and many happy, safe miles on your {model} 🛵 With warm wishes from all of us at {business_name}.",
    text_bn:
      "শুভ জন্মদিন {customer_name}! 🎂 আপনার জন্য রইল আনন্দ, সুস্বাস্থ্য এবং আপনার {model}-এ অনেক সুন্দর ও নিরাপদ যাত্রার শুভেচ্ছা 🛵 {business_name}-এর সবার পক্ষ থেকে আন্তরিক শুভকামনা।",
  },
  {
    type: "festival_wish",
    label: "Festival Wish",
    text_en:
      "Warm festive wishes to you and your family, {customer_name}! 🎉 May your days be full of joy and safe rides. With love, {business_name} 🙏",
    text_bn:
      "নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! 🎉 আনন্দে ও নিরাপদ যাত্রায় আপনার দিনগুলি ভরে উঠুক। শুভেচ্ছান্তে, {business_name} 🙏",
  },
  {
    type: "service_completed",
    label: "Free Service Completed (next service follows)",
    text_en:
      "Thank you {customer_name}! 🙏 Your {service_ordinal} free service for your {model} is complete ✅ Your next free service (#{next_service_number}) is due around {next_due_date} or at {next_km_target} km, whichever comes first. Ride safe — {business_name}.\n⭐ If you enjoyed our service, please rate us on Google: {google_review_link}",
    text_bn:
      "ধন্যবাদ {customer_name}! 🙏 আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে ✅ পরবর্তী ফ্রি সার্ভিস (#{next_service_number}) {next_due_date} নাগাদ অথবা {next_km_target} কিমি পূর্ণ হলে, যেটি আগে হয়। নিরাপদে চালান — {business_name}।\n⭐ আমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}",
  },
  {
    type: "service_completed_final",
    label: "Free Service Completed (last free service)",
    text_en:
      "Thank you {customer_name}! 🙏 Your {service_ordinal} free service for your {model} is complete ✅ That was your last one, so all your free services are now completed. Thank you for riding with {business_name}; we are always here for your next service.\n⭐ If you enjoyed our service, please rate us on Google: {google_review_link}",
    text_bn:
      "ধন্যবাদ {customer_name}! 🙏 আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে ✅ এটিই ছিল শেষ ফ্রি সার্ভিস, তাই আপনার সব ফ্রি সার্ভিস এখন সম্পূর্ণ। {business_name}-এর সঙ্গে থাকার জন্য ধন্যবাদ; পরবর্তী সার্ভিসের জন্য আমরা সবসময় পাশে আছি।\n⭐ আমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}",
  },
  {
    type: "free_services_complete",
    label: "All Free Services Completed (care advice)",
    text_en:
      "Congratulations {customer_name}! 🎉 All 3 free services for your {model} are now complete ✅ To keep your scooty in top shape, please get it checked regularly by our technician at {business_name} A routine check helps your battery stay healthy and gives you a smooth, trouble-free ride 🔋 We are always happy to help!",
    text_bn:
      "অভিনন্দন {customer_name}! 🎉 আপনার {model}-এর ৩টি ফ্রি সার্ভিসই এখন সম্পূর্ণ ✅ স্কুটি সবসময় ভালো রাখতে নিয়মিত {business_name}-এর টেকনিশিয়ানকে দিয়ে দেখিয়ে নিন নিয়মিত পরীক্ষায় ব্যাটারির স্বাস্থ্য ভালো থাকে এবং যাত্রা হয় মসৃণ ও ঝামেলামুক্ত 🔋 আমরা সবসময় আপনার পাশে আছি!",
  },
  {
    type: "care_checkup_reminder",
    label: "Care Check-up Reminder (every 4 months)",
    text_en:
      "Hi {customer_name} 😊 A friendly reminder from {business_name}: it is time for a regular check-up of your {model} A quick look by our technician keeps your battery healthy 🔋 and your rides trouble-free 🛵\nBook your slot here: {booking_link}",
    text_bn:
      "নমস্কার {customer_name} 😊 {business_name} থেকে একটি ছোট্ট মনে করিয়ে দেওয়া: আপনার {model}-এর নিয়মিত চেক-আপের সময় হয়েছে আমাদের টেকনিশিয়ানের একটু দেখাতেই ব্যাটারি ভালো থাকে 🔋 আর যাত্রা হয় ঝামেলামুক্ত 🛵\nএখানে বুক করুন: {booking_link}",
  },
];

/**
 * Brings a stored template list up to date without touching owner edits: built-ins that are
 * missing are added, and a built-in whose text still equals its previous default (never edited)
 * is replaced by the current default. Anything the owner changed is left exactly as it is.
 */
export function mergeDefaultTemplates(
  stored: MessageTemplate[],
  nowIso: string
): MessageTemplate[] {
  const have = new Set(stored.map((t) => t.type));
  let changed = false;
  const upgraded = stored.map((t) => {
    const legacy = LEGACY_TEMPLATE_TEXTS.find(
      (l) => l.type === t.type && l.text_en === t.text_en && l.text_bn === t.text_bn
    );
    const current = legacy && DEFAULT_TEMPLATES.find((d) => d.type === t.type);
    if (!current || (current.text_en === t.text_en && current.text_bn === t.text_bn)) return t;
    changed = true;
    return { ...t, text_en: current.text_en, text_bn: current.text_bn, updated_at: nowIso };
  });
  const missing = DEFAULT_TEMPLATES.filter((t) => !have.has(t.type)).map((t) => ({
    ...t,
    updated_at: nowIso,
  }));
  return missing.length > 0 || changed ? [...upgraded, ...missing] : stored;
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
  free_services_complete: { label: "Care advice after free services", shortLabel: "Care advice", tone: "emerald", group: "service" },
  care_checkup_reminder: { label: "Care check-up (every 4 months)", shortLabel: "Check-up", tone: "sky", group: "service" },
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

type Lang = "en" | "bn";

const NO_BOOKING_LINE: Record<Lang, string> = {
  en: "Please visit or call our showroom to book.",
  bn: "শোরুমে এসে বা ফোন করে বুক করতে পারেন।",
};

/**
 * When a link is not configured, a whole "Book here: {link}" / "Please rate us on Google: {link}"
 * line is dropped (booking gets a showroom hint instead). Single-line templates, such as ones the
 * owner wrote, are left to the phrase cleaner below.
 */
function dropMissingLinkLines(text: string, hasReview: boolean, hasBooking: boolean, lang: Lang): string {
  const lines = text.split("\n");
  if (lines.length < 2) return text;
  const out: string[] = [];
  for (const line of lines) {
    if (!hasReview && line.includes("{google_review_link}")) continue;
    if (!hasBooking && line.includes("{booking_link}")) {
      out.push(NO_BOOKING_LINE[lang]);
      continue;
    }
    out.push(line);
  }
  return out.join("\n").trim();
}

function cleanMissingLinkPhrases(text: string, hasReview: boolean, hasBooking: boolean, lang: Lang): string {
  let out = text;
  if (!hasBooking) {
    out = out
      .replace(/\s*(?:Book your slot here|Book now|Book immediately|Book your visit|Book your next service slot online with [^:]+):\s*(?=\.|$|\n)/gi, " Visit or call our showroom to book.")
      .replace(/\s*(?:এখানে বুক করুন|বুক করুন|দ্রুত বুক করুন|সার্ভিস বুক করুন|অনলাইনে বুক করুন):\s*(?=$|\n)/g, " শোরুমে যোগাযোগ করে বুক করুন।")
      .replace(/\s*Book [^:\n]{0,60}:\s*(?=$|\n)/g, " Visit or call our showroom to book.")
      .replace(/\s*\{booking_link\}/g, "");
  }
  if (!hasReview) {
    out = out
      .replace(/\s*on Google:\s*(?:\{google_review_link\})?\s*$/i, " on Google!")
      .replace(/\s*গুগলে আপনার মতামত জানান:\s*(?:\{google_review_link\})?\s*$/g, " গুগলে আপনার মতামত জানান।")
      .replace(/\s*গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন:\s*(?:\{google_review_link\})?\s*$/g, " গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন।")
      .replace(/\s*\{google_review_link\}/g, "");
  }
  if (!hasBooking || !hasReview) {
    out = out.replace(/:\s*$/g, lang === "bn" ? "।" : ".");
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

  const prepare = (text: string, lang: Lang) =>
    dropMissingLinkLines(text, hasReview, hasBooking, lang);
  const en = cleanMissingLinkPhrases(interpolate(prepare(found.text_en, "en"), vars), hasReview, hasBooking, "en");
  const bn = cleanMissingLinkPhrases(interpolate(prepare(found.text_bn, "bn"), vars), hasReview, hasBooking, "bn");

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
  const emojiRun = "(?:[\\p{Extended_Pictographic}\\u200d\\ufe0f]+\\s*)?";
  const enGreeting = new RegExp(`^(?:Hello|Hi|Dear) ${escaped}[,!]?\\s*${emojiRun}`, "u");
  const bnGreeting = new RegExp(`^নমস্কার ${escaped}[,!]?\\s*${emojiRun}`, "u");
  const upperFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const parts = messages.map(splitBilingualMessage).map((p) => ({
    en: upperFirst(p.en.replace(enGreeting, "")),
    bn: p.bn.replace(bnGreeting, ""),
  }));
  const en = [
    `Hi ${customerName} 😊 ${parts.length} updates from ${businessName}:`,
    ...parts.map((p, i) => `${i + 1}. ${p.en}`),
  ].join("\n\n");
  const bn = [
    `নমস্কার ${customerName} 🙏 ${businessName} থেকে ${toBnNumber(parts.length)}টি বার্তা:`,
    ...parts.map((p, i) => `${toBnNumber(i + 1)}. ${p.bn || p.en}`),
  ].join("\n\n");
  return `${en}\n\nবাংলা:\n${bn}`;
}

const EMAIL_SUBJECT_PREFIX: Record<string, string> = {
  delivery_thanks: "🎉 Congratulations on your new ride!",
  google_review_delivery: "⭐ How is your new ride? We would love your feedback",
  service_reminder_7d: "📅 Your free service is coming up",
  service_due: "🔧 Your free service is due today",
  service_grace_ending: "🙏 A gentle reminder about your free service",
  service_void: "🙏 About your free service",
  service_feedback: "😊 How is your ride feeling?",
  google_review_service: "⭐ Thank you for visiting us",
  booking_link: "🔧 Book your next service",
  emi_reminder: "📅 A friendly EMI reminder",
  birthday_wish: "🎂 Happy Birthday!",
  festival_wish: "🎉 Warm festive wishes",
  service_completed: "✅ Your free service is complete",
  service_completed_final: "✅ All your free services are complete",
  free_services_complete: "🔋 Keeping your ride in top shape",
  care_checkup_reminder: "🔧 Time for a friendly check-up",
};

/** Friendly, emoji-led email subject: business name first, then what the message is about. */
export function emailSubjectFor(type: string, businessName: string, count = 1): string {
  if (count > 1) return `${businessName} — ${count} updates for you 😊`;
  const prefix = EMAIL_SUBJECT_PREFIX[type] ?? `😊 ${getReminderMeta(type).label}`;
  return `${businessName} — ${prefix}`;
}
