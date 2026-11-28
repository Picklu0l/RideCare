-- RideCare Version 1: Default Bilingual Templates (EN + BN) and Default Settings

INSERT INTO public.settings (
  id,
  owner_name,
  business_name,
  owner_phone,
  sender_email,
  google_review_link,
  booking_link
) VALUES (
  'default',
  'Biswajit Howladar',
  'RideCare Motors',
  '+919830011223',
  'ridecare.motors@gmail.com',
  'https://g.page/r/ridecare-motors/review',
  'https://ridecare-motors.example.com/book'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.templates (type, label, text_en, text_bn) VALUES
(
  'delivery_thanks',
  'Delivery Thank You',
  'Congratulations {customer_name}! Thank you for choosing {business_name} for your new {model} ({reg_no}). Your 3 free services are scheduled at 1, 2, and 3 months (500 / 1000 / 1500 km). Ride safe!',
  'অভিনন্দন {customer_name}! {business_name} থেকে আপনার নতুন {model} ({reg_no}) নেওয়ার জন্য ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। নিরাপদে যাত্রা করুন!'
),
(
  'google_review_delivery',
  'Google Review (After Delivery)',
  'Hello {customer_name}, we hope you are enjoying your new {model}! Please spare 30 seconds to share your delivery experience with {business_name} on Google: {google_review_link}',
  'নমস্কার {customer_name}, আশা করি আপনার নতুন {model} নিয়ে ভালো অভিজ্ঞতা হচ্ছে! অনুগ্রহ করে {business_name} সম্পর্কে গুগলে আপনার মতামত জানান: {google_review_link}'
),
(
  'service_reminder_7d',
  'Free Service Reminder (7 Days Before)',
  'Reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} ({reg_no}) is due on {due_date}. Book your slot here: {booking_link}',
  '{business_name} থেকে রিমাইন্ডার: আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আগামী {due_date} তারিখে নির্ধারিত। এখানে বুক করুন: {booking_link}'
),
(
  'service_due',
  'Free Service Due Today',
  'Hello {customer_name}, Free Service #{service_number} ({km_target} km) for your {model} ({reg_no}) is due today ({due_date}). Grace period is 10 days (till {grace_end_date}). Book now: {booking_link}',
  'নমস্কার {customer_name}, আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত। ১০ দিনের গ্রেস পিরিয়ড ({grace_end_date} পর্যন্ত) রয়েছে। বুক করুন: {booking_link}'
),
(
  'service_grace_ending',
  'Service Grace Ending (Last Day)',
  'Urgent from {business_name}: Today ({grace_end_date}) is the LAST grace day for Free Service #{service_number} of your {model} ({reg_no}). After today, free service becomes void and a Rs 100 charge applies. Book immediately: {booking_link}',
  '{business_name} থেকে জরুরি বার্তা: আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড আজ ({grace_end_date}) শেষ হচ্ছে। আজকের পর ফ্রি সার্ভিস বাতিল হয়ে ১০০ টাকা চার্জ প্রযোজ্য হবে। দ্রুত বুক করুন: {booking_link}'
),
(
  'service_void',
  'Service Void Notice (Rs 100 Charge)',
  'Notice from {business_name}: The 10-day grace period for Free Service #{service_number} of {model} ({reg_no}) has ended. Free service is now void and a Rs 100 service charge applies. Book your visit: {booking_link}',
  '{business_name} থেকে বিজ্ঞপ্তি: আপনার {model} ({reg_no})-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে। ফ্রি সার্ভিসটি বাতিল হয়েছে এবং এখন ১০০ টাকা সার্ভিস চার্জ প্রযোজ্য। সার্ভিস বুক করুন: {booking_link}'
),
(
  'service_feedback',
  'Service Feedback (Next Day)',
  'Hello {customer_name}, thank you for servicing your {model} ({reg_no}) at {business_name} yesterday. How is your ride feeling today? Reply to us if you need any further check.',
  'নমস্কার {customer_name}, গতকাল {business_name}-এ আপনার {model} ({reg_no}) সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কোনো সমস্যা হলে আমাদের জানান।'
),
(
  'google_review_service',
  'Google Review (After Service)',
  'Hello {customer_name}, glad we could service your {model} at {business_name}! Please rate our service team on Google: {google_review_link}',
  'নমস্কার {customer_name}, {business_name}-এ আপনার {model} সার্ভিস করতে পেরে আমরা আনন্দিত! অনুগ্রহ করে গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন: {google_review_link}'
),
(
  'booking_link',
  'Book Service Appointment',
  'Hello {customer_name}, keep your {model} ({reg_no}) running smoothly! Book your next service slot online with {business_name}: {booking_link}',
  'নমস্কার {customer_name}, আপনার {model} ({reg_no}) ভালো রাখতে সময়মতো সার্ভিস করান! অনলাইনে বুক করুন: {booking_link}'
),
(
  'emi_3d',
  'Loan EMI Reminder (3 Days Before)',
  'EMI Reminder from {business_name}: Your {company} loan EMI for {model} ({reg_no}) is coming up in 3 days on {emi_date}. Please keep your account funded to avoid late charges.',
  '{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের EMI আগামী ৩ দিনের মধ্যে {emi_date} তারিখে রয়েছে। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।'
),
(
  'emi_1d',
  'Loan EMI Reminder (1 Day Before)',
  'EMI Reminder from {business_name}: Your {company} loan EMI for {model} ({reg_no}) is due tomorrow ({emi_date}). Please ensure sufficient balance.',
  '{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের EMI আগামীকাল ({emi_date})। অনুগ্রহ করে অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স রাখুন।'
),
(
  'emi_due',
  'Loan EMI Due Today',
  'Hello {customer_name}, your {company} loan EMI for {model} ({reg_no}) is due today ({emi_date}). Thank you!',
  'নমস্কার {customer_name}, আপনার {model} ({reg_no})-এর {company} লোনের EMI আজ ({emi_date}) নির্ধারিত। ধন্যবাদ!'
)
ON CONFLICT (type) DO NOTHING;

-- Optional: Keep Supabase free-tier project active with pg_cron (run in Supabase SQL editor if pg_cron is enabled):
-- SELECT cron.schedule('ridecare-keepalive', '0 */12 * * *', $$SELECT 1;$$);
