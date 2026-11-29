-- 013: Care advice after all 3 free services + 4-monthly care check-up reminder templates.
-- Additive only: inserts two built-in templates; never overwrites an owner-edited template.
INSERT INTO public.templates (type, label, text_en, text_bn) VALUES
(
  'free_services_complete',
  'All Free Services Completed (care advice)',
  'Congratulations {customer_name}! 🎉 All 3 free services for your {model} are now complete ✅ To keep your scooty in top shape, please get it checked regularly by our technician at {business_name} A routine check helps your battery stay healthy and gives you a smooth, trouble-free ride 🔋 We are always happy to help!',
  E'অভিনন্দন {customer_name}! 🎉 আপনার {model}-এর ৩টি ফ্রি সার্ভিসই এখন সম্পূর্ণ ✅ স্কুটি সবসময় ভালো রাখতে নিয়মিত {business_name}-এর টেকনিশিয়ানকে দিয়ে দেখিয়ে নিন নিয়মিত পরীক্ষায় ব্যাটারির স্বাস্থ্য ভালো থাকে এবং যাত্রা হয় মসৃণ ও ঝামেলামুক্ত 🔋 আমরা সবসময় আপনার পাশে আছি!'
),
(
  'care_checkup_reminder',
  'Care Check-up Reminder (every 4 months)',
  E'Hi {customer_name} 😊 A friendly reminder from {business_name}: it is time for a regular check-up of your {model} A quick look by our technician keeps your battery healthy 🔋 and your rides trouble-free 🛵\nBook your slot here: {booking_link}',
  E'নমস্কার {customer_name} 😊 {business_name} থেকে একটি ছোট্ট মনে করিয়ে দেওয়া: আপনার {model}-এর নিয়মিত চেক-আপের সময় হয়েছে আমাদের টেকনিশিয়ানের একটু দেখাতেই ব্যাটারি ভালো থাকে 🔋 আর যাত্রা হয় ঝামেলামুক্ত 🛵\nএখানে বুক করুন: {booking_link}'
)
ON CONFLICT (type) DO NOTHING;
