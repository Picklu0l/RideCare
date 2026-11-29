/**
 * Exact text of the built-in templates before the friendly rewrite. A stored template that still
 * equals one of these has never been edited by the owner, so it is safe to upgrade.
 */
export const LEGACY_TEMPLATE_TEXTS: ReadonlyArray<{ type: string; text_en: string; text_bn: string }> = [
  {
    "type": "delivery_thanks",
    "text_en": "Congratulations {customer_name}! Thank you for choosing {business_name} for your new {model}. Your 3 free services are scheduled at 1, 2, and 3 months (500 / 1000 / 1500 km). Ride safe!",
    "text_bn": "অভিনন্দন {customer_name}! {business_name} থেকে আপনার নতুন {model} নেওয়ার জন্য ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। নিরাপদে যাত্রা করুন!"
  },
  {
    "type": "google_review_delivery",
    "text_en": "Hello {customer_name}, we hope you are enjoying your new {model}! Please spare 30 seconds to share your delivery experience with {business_name} on Google: {google_review_link}",
    "text_bn": "নমস্কার {customer_name}, আশা করি আপনার নতুন {model} নিয়ে ভালো অভিজ্ঞতা হচ্ছে! অনুগ্রহ করে {business_name} সম্পর্কে গুগলে আপনার মতামত জানান: {google_review_link}"
  },
  {
    "type": "service_reminder_7d",
    "text_en": "Reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} is due on {due_date}. Book your slot here: {booking_link}",
    "text_bn": "{business_name} থেকে রিমাইন্ডার: আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আগামী {due_date} তারিখে নির্ধারিত। এখানে বুক করুন: {booking_link}"
  },
  {
    "type": "service_due",
    "text_en": "Hello {customer_name}, Free Service #{service_number} ({km_target} km) for your {model} is due today ({due_date}). Grace period is 10 days (till {grace_end_date}). Book now: {booking_link}",
    "text_bn": "নমস্কার {customer_name}, আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত। ১০ দিনের গ্রেস পিরিয়ড ({grace_end_date} পর্যন্ত) রয়েছে। বুক করুন: {booking_link}"
  },
  {
    "type": "service_grace_ending",
    "text_en": "Urgent from {business_name}: Today ({grace_end_date}) is the LAST grace day for Free Service #{service_number} of your {model}. After today, free service becomes void and a Rs 100 charge applies. Book immediately: {booking_link}",
    "text_bn": "{business_name} থেকে জরুরি বার্তা: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড আজ ({grace_end_date}) শেষ হচ্ছে। আজকের পর ফ্রি সার্ভিস বাতিল হয়ে ১০০ টাকা চার্জ প্রযোজ্য হবে। দ্রুত বুক করুন: {booking_link}"
  },
  {
    "type": "service_void",
    "text_en": "Notice from {business_name}: The 10-day grace period for Free Service #{service_number} of {model} has ended. Free service is now void and a Rs 100 service charge applies. Book your visit: {booking_link}",
    "text_bn": "{business_name} থেকে বিজ্ঞপ্তি: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে। ফ্রি সার্ভিসটি বাতিল হয়েছে এবং এখন ১০০ টাকা সার্ভিস চার্জ প্রযোজ্য। সার্ভিস বুক করুন: {booking_link}"
  },
  {
    "type": "service_feedback",
    "text_en": "Hello {customer_name}, thank you for servicing your {model} at {business_name} yesterday. How is your ride feeling today? Reply to us if you need any further check.",
    "text_bn": "নমস্কার {customer_name}, গতকাল {business_name}-এ আপনার {model} সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কোনো সমস্যা হলে আমাদের জানান।"
  },
  {
    "type": "google_review_service",
    "text_en": "Hello {customer_name}, glad we could service your {model} at {business_name}! Please rate our service team on Google: {google_review_link}",
    "text_bn": "নমস্কার {customer_name}, {business_name}-এ আপনার {model} সার্ভিস করতে পেরে আমরা আনন্দিত! অনুগ্রহ করে গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন: {google_review_link}"
  },
  {
    "type": "booking_link",
    "text_en": "Hello {customer_name}, keep your {model} running smoothly! Book your next service slot online with {business_name}: {booking_link}",
    "text_bn": "নমস্কার {customer_name}, আপনার {model} ভালো রাখতে সময়মতো সার্ভিস করান! অনলাইনে বুক করুন: {booking_link}"
  },
  {
    "type": "emi_reminder",
    "text_en": "EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} is due on {emi_date}. Please keep your account funded to avoid late charges.",
    "text_bn": "{business_name} থেকে EMI রিমাইন্ডার: আপনার {model}-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) {emi_date} তারিখে নির্ধারিত। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।"
  },
  {
    "type": "birthday_wish",
    "text_en": "Happy Birthday {customer_name}! Wishing you joy, good health and many safe miles on your {model} from all of us at {business_name}.",
    "text_bn": "শুভ জন্মদিন {customer_name}! {business_name}-এর পক্ষ থেকে আপনার সুস্বাস্থ্য, আনন্দ এবং আপনার {model}-এ নিরাপদ যাত্রার শুভেচ্ছা রইল।"
  },
  {
    "type": "festival_wish",
    "text_en": "Warm festive wishes to you and your family, {customer_name}! Ride safe and celebrate with joy — {business_name}.",
    "text_bn": "নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! নিরাপদে যাত্রা করুন — {business_name}।"
  },
  {
    "type": "service_completed",
    "text_en": "Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. Your next free service (#{next_service_number}) is due around {next_due_date} or at {next_km_target} km, whichever comes first. Ride safe — {business_name}.\nIf you enjoyed our service, please rate us on Google: {google_review_link}",
    "text_bn": "ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। পরবর্তী ফ্রি সার্ভিস (#{next_service_number}) {next_due_date} নাগাদ অথবা {next_km_target} কিমি পূর্ণ হলে, যেটি আগে হয়। নিরাপদে যাত্রা করুন — {business_name}।\nআমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}"
  },
  {
    "type": "service_completed_final",
    "text_en": "Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. That was your last one, so all your free services are now completed. Thank you for riding with {business_name}; we are always here for your next service.\nIf you enjoyed our service, please rate us on Google: {google_review_link}",
    "text_bn": "ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। এটিই ছিল শেষ ফ্রি সার্ভিস, তাই আপনার সব ফ্রি সার্ভিস এখন সম্পূর্ণ। {business_name}-এর সঙ্গে থাকার জন্য ধন্যবাদ; পরবর্তী সার্ভিসের জন্য আমরা সবসময় পাশে আছি।\nআমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}"
  }
];
