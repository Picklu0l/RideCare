-- Friendly, emoji-warm rewrite of every built-in message template.
-- Safe by design: a row is only rewritten while its English AND Bengali text still equal the
-- previous built-in text exactly (never edited by the owner). Customised rows are left untouched.
-- Nothing is deleted. Re-running is a no-op because the new text no longer matches the old text.

begin;

update public.templates
   set text_en = $new_en$Congratulations {customer_name}! 🎉 Thank you for choosing {business_name} for your new {model} 🛵. Your 3 free services are planned at 1, 2 and 3 months (500 / 1000 / 1500 km). Happy and safe riding!$new_en$,
       text_bn = $new_bn$অভিনন্দন {customer_name}! 🎉 {business_name} থেকে আপনার নতুন {model} 🛵 নেওয়ার জন্য অনেক ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। আনন্দে ও নিরাপদে চালান!$new_bn$,
       updated_at = now()
 where type = 'delivery_thanks'
   and text_en = $old_en$Congratulations {customer_name}! Thank you for choosing {business_name} for your new {model}. Your 3 free services are scheduled at 1, 2, and 3 months (500 / 1000 / 1500 km). Ride safe!$old_en$
   and text_bn = $old_bn$অভিনন্দন {customer_name}! {business_name} থেকে আপনার নতুন {model} নেওয়ার জন্য ধন্যবাদ। আপনার ৩টি ফ্রি সার্ভিস ১, ২ ও ৩ মাসে (৫০০ / ১০০০ / ১৫০০ কিমি) নির্ধারিত আছে। নিরাপদে যাত্রা করুন!$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 😊 We hope you are enjoying your new {model}! If you can spare 30 seconds, your delivery experience with {business_name} would mean a lot to us ⭐
Please rate us on Google: {google_review_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 😊 আশা করি আপনার নতুন {model} নিয়ে ভালো অভিজ্ঞতা হচ্ছে! ৩০ সেকেন্ড সময় হলে {business_name} সম্পর্কে আপনার অভিজ্ঞতা জানালে আমরা খুব খুশি হব ⭐
গুগলে আমাদের রেটিং দিন: {google_review_link}$new_bn$,
       updated_at = now()
 where type = 'google_review_delivery'
   and text_en = $old_en$Hello {customer_name}, we hope you are enjoying your new {model}! Please spare 30 seconds to share your delivery experience with {business_name} on Google: {google_review_link}$old_en$
   and text_bn = $old_bn$নমস্কার {customer_name}, আশা করি আপনার নতুন {model} নিয়ে ভালো অভিজ্ঞতা হচ্ছে! অনুগ্রহ করে {business_name} সম্পর্কে গুগলে আপনার মতামত জানান: {google_review_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 😊 A friendly reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} is due on {due_date} 📅
Book your slot here: {booking_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 🙏 {business_name} থেকে একটি ছোট্ট মনে করিয়ে দেওয়া: আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) {due_date} তারিখে নির্ধারিত 📅
এখানে বুক করুন: {booking_link}$new_bn$,
       updated_at = now()
 where type = 'service_reminder_7d'
   and text_en = $old_en$Reminder from {business_name}: Free Service #{service_number} ({km_target} km) for your {model} is due on {due_date}. Book your slot here: {booking_link}$old_en$
   and text_bn = $old_bn${business_name} থেকে রিমাইন্ডার: আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আগামী {due_date} তারিখে নির্ধারিত। এখানে বুক করুন: {booking_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 😊 Free Service #{service_number} ({km_target} km) for your {model} is due today ({due_date}) 🔧 No rush, you have a 10-day grace period until {grace_end_date}.
Book your slot here: {booking_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 🙏 আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত 🔧 চিন্তার কিছু নেই, {grace_end_date} পর্যন্ত ১০ দিনের গ্রেস পিরিয়ড রয়েছে।
এখানে বুক করুন: {booking_link}$new_bn$,
       updated_at = now()
 where type = 'service_due'
   and text_en = $old_en$Hello {customer_name}, Free Service #{service_number} ({km_target} km) for your {model} is due today ({due_date}). Grace period is 10 days (till {grace_end_date}). Book now: {booking_link}$old_en$
   and text_bn = $old_bn$নমস্কার {customer_name}, আপনার {model}-এর ফ্রি সার্ভিস #{service_number} ({km_target} কিমি) আজ ({due_date}) নির্ধারিত। ১০ দিনের গ্রেস পিরিয়ড ({grace_end_date} পর্যন্ত) রয়েছে। বুক করুন: {booking_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 🙏 A gentle reminder from {business_name}: today ({grace_end_date}) is the last day of the grace period for Free Service #{service_number} of your {model} 🔧 After today the free service ends and a ₹100 service charge applies, so we would love to see you today.
Book your slot here: {booking_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 🙏 {business_name} থেকে একটু মনে করিয়ে দিচ্ছি: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর গ্রেস পিরিয়ডের আজ ({grace_end_date}) শেষ দিন 🔧 আজকের পর ফ্রি সার্ভিস শেষ হবে এবং ₹১০০ সার্ভিস চার্জ প্রযোজ্য হবে। আজই আসতে পারলে আমরা খুশি হব।
এখানে বুক করুন: {booking_link}$new_bn$,
       updated_at = now()
 where type = 'service_grace_ending'
   and text_en = $old_en$Urgent from {business_name}: Today ({grace_end_date}) is the LAST grace day for Free Service #{service_number} of your {model}. After today, free service becomes void and a Rs 100 charge applies. Book immediately: {booking_link}$old_en$
   and text_bn = $old_bn${business_name} থেকে জরুরি বার্তা: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড আজ ({grace_end_date}) শেষ হচ্ছে। আজকের পর ফ্রি সার্ভিস বাতিল হয়ে ১০০ টাকা চার্জ প্রযোজ্য হবে। দ্রুত বুক করুন: {booking_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 🙏 A note from {business_name}: the 10-day grace period for Free Service #{service_number} of your {model} has ended, so this visit now carries a ₹100 service charge. We are always happy to look after your ride 🛵
Book your visit here: {booking_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 🙏 {business_name} থেকে জানাই: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে, তাই এখন সার্ভিসে ₹১০০ চার্জ প্রযোজ্য। তবুও আপনার স্কুটির যত্ন নিতে আমরা সবসময় খুশি 🛵
সার্ভিস বুক করুন: {booking_link}$new_bn$,
       updated_at = now()
 where type = 'service_void'
   and text_en = $old_en$Notice from {business_name}: The 10-day grace period for Free Service #{service_number} of {model} has ended. Free service is now void and a Rs 100 service charge applies. Book your visit: {booking_link}$old_en$
   and text_bn = $old_bn${business_name} থেকে বিজ্ঞপ্তি: আপনার {model}-এর ফ্রি সার্ভিস #{service_number}-এর ১০ দিনের গ্রেস পিরিয়ড শেষ হয়েছে। ফ্রি সার্ভিসটি বাতিল হয়েছে এবং এখন ১০০ টাকা সার্ভিস চার্জ প্রযোজ্য। সার্ভিস বুক করুন: {booking_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 😊 Thank you for servicing your {model} with {business_name} yesterday. How is your ride feeling today? If you notice anything, just reply and we will happily check it 🔧$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 😊 গতকাল {business_name}-এ আপনার {model} সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কিছু মনে হলে শুধু আমাদের জানান, আমরা খুশি হয়ে দেখে দেব 🔧$new_bn$,
       updated_at = now()
 where type = 'service_feedback'
   and text_en = $old_en$Hello {customer_name}, thank you for servicing your {model} at {business_name} yesterday. How is your ride feeling today? Reply to us if you need any further check.$old_en$
   and text_bn = $old_bn$নমস্কার {customer_name}, গতকাল {business_name}-এ আপনার {model} সার্ভিস করানোর জন্য ধন্যবাদ। আজ স্কুটি কেমন চলছে? কোনো সমস্যা হলে আমাদের জানান।$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 😊 It was a pleasure servicing your {model} at {business_name}! If you were happy with us, a quick rating would mean a lot ⭐
Please rate us on Google: {google_review_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 😊 {business_name}-এ আপনার {model} সার্ভিস করতে পেরে আমরা আনন্দিত! আমাদের কাজ ভালো লাগলে একটি ছোট্ট রেটিং আমাদের কাছে অনেক মূল্যবান ⭐
গুগলে আমাদের রেটিং দিন: {google_review_link}$new_bn$,
       updated_at = now()
 where type = 'google_review_service'
   and text_en = $old_en$Hello {customer_name}, glad we could service your {model} at {business_name}! Please rate our service team on Google: {google_review_link}$old_en$
   and text_bn = $old_bn$নমস্কার {customer_name}, {business_name}-এ আপনার {model} সার্ভিস করতে পেরে আমরা আনন্দিত! অনুগ্রহ করে গুগলে আমাদের সার্ভিস সম্পর্কে রেটিং দিন: {google_review_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 😊 Keep your {model} running smoothly! You can book your next service with {business_name} whenever it suits you 🔧
Book here: {booking_link}$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 😊 আপনার {model} সবসময় ভালো রাখতে সময়মতো সার্ভিস করান 🔧 আপনার সুবিধামতো সময়ে বুক করতে পারেন।
এখানে বুক করুন: {booking_link}$new_bn$,
       updated_at = now()
 where type = 'booking_link'
   and text_en = $old_en$Hello {customer_name}, keep your {model} running smoothly! Book your next service slot online with {business_name}: {booking_link}$old_en$
   and text_bn = $old_bn$নমস্কার {customer_name}, আপনার {model} ভালো রাখতে সময়মতো সার্ভিস করান! অনলাইনে বুক করুন: {booking_link}$old_bn$;

update public.templates
   set text_en = $new_en$Hi {customer_name} 🙏 A friendly note from {business_name}: your {company} EMI of {emi_amount} (EMI {emi_no} of {tenure}) for your {model} is due on {emi_date} 📅 Please keep your account ready. Thank you!$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name} 🙏 {business_name} থেকে একটি ছোট্ট মনে করিয়ে দেওয়া: আপনার {model}-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) {emi_date} তারিখে নির্ধারিত 📅 অনুগ্রহ করে অ্যাকাউন্টে প্রয়োজনীয় ব্যালেন্স রাখবেন। ধন্যবাদ!$new_bn$,
       updated_at = now()
 where type = 'emi_reminder'
   and text_en = $old_en$EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} is due on {emi_date}. Please keep your account funded to avoid late charges.$old_en$
   and text_bn = $old_bn${business_name} থেকে EMI রিমাইন্ডার: আপনার {model}-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) {emi_date} তারিখে নির্ধারিত। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।$old_bn$;

update public.templates
   set text_en = $new_en$Happy Birthday {customer_name}! 🎂 Wishing you joy, good health and many happy, safe miles on your {model} 🛵 With warm wishes from all of us at {business_name}.$new_en$,
       text_bn = $new_bn$শুভ জন্মদিন {customer_name}! 🎂 আপনার জন্য রইল আনন্দ, সুস্বাস্থ্য এবং আপনার {model}-এ অনেক সুন্দর ও নিরাপদ যাত্রার শুভেচ্ছা 🛵 {business_name}-এর সবার পক্ষ থেকে আন্তরিক শুভকামনা।$new_bn$,
       updated_at = now()
 where type = 'birthday_wish'
   and text_en = $old_en$Happy Birthday {customer_name}! Wishing you joy, good health and many safe miles on your {model} from all of us at {business_name}.$old_en$
   and text_bn = $old_bn$শুভ জন্মদিন {customer_name}! {business_name}-এর পক্ষ থেকে আপনার সুস্বাস্থ্য, আনন্দ এবং আপনার {model}-এ নিরাপদ যাত্রার শুভেচ্ছা রইল।$old_bn$;

update public.templates
   set text_en = $new_en$Warm festive wishes to you and your family, {customer_name}! 🎉 May your days be full of joy and safe rides. With love, {business_name} 🙏$new_en$,
       text_bn = $new_bn$নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! 🎉 আনন্দে ও নিরাপদ যাত্রায় আপনার দিনগুলি ভরে উঠুক। শুভেচ্ছান্তে, {business_name} 🙏$new_bn$,
       updated_at = now()
 where type = 'festival_wish'
   and text_en = $old_en$Warm festive wishes to you and your family, {customer_name}! Ride safe and celebrate with joy — {business_name}.$old_en$
   and text_bn = $old_bn$নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! নিরাপদে যাত্রা করুন — {business_name}।$old_bn$;

update public.templates
   set text_en = $new_en$Thank you {customer_name}! 🙏 Your {service_ordinal} free service for your {model} is complete ✅ Your next free service (#{next_service_number}) is due around {next_due_date} or at {next_km_target} km, whichever comes first. Ride safe — {business_name}.
⭐ If you enjoyed our service, please rate us on Google: {google_review_link}$new_en$,
       text_bn = $new_bn$ধন্যবাদ {customer_name}! 🙏 আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে ✅ পরবর্তী ফ্রি সার্ভিস (#{next_service_number}) {next_due_date} নাগাদ অথবা {next_km_target} কিমি পূর্ণ হলে, যেটি আগে হয়। নিরাপদে চালান — {business_name}।
⭐ আমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}$new_bn$,
       updated_at = now()
 where type = 'service_completed'
   and text_en = $old_en$Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. Your next free service (#{next_service_number}) is due around {next_due_date} or at {next_km_target} km, whichever comes first. Ride safe — {business_name}.
If you enjoyed our service, please rate us on Google: {google_review_link}$old_en$
   and text_bn = $old_bn$ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। পরবর্তী ফ্রি সার্ভিস (#{next_service_number}) {next_due_date} নাগাদ অথবা {next_km_target} কিমি পূর্ণ হলে, যেটি আগে হয়। নিরাপদে যাত্রা করুন — {business_name}।
আমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}$old_bn$;

update public.templates
   set text_en = $new_en$Thank you {customer_name}! 🙏 Your {service_ordinal} free service for your {model} is complete ✅ That was your last one, so all your free services are now completed. Thank you for riding with {business_name}; we are always here for your next service.
⭐ If you enjoyed our service, please rate us on Google: {google_review_link}$new_en$,
       text_bn = $new_bn$ধন্যবাদ {customer_name}! 🙏 আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে ✅ এটিই ছিল শেষ ফ্রি সার্ভিস, তাই আপনার সব ফ্রি সার্ভিস এখন সম্পূর্ণ। {business_name}-এর সঙ্গে থাকার জন্য ধন্যবাদ; পরবর্তী সার্ভিসের জন্য আমরা সবসময় পাশে আছি।
⭐ আমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}$new_bn$,
       updated_at = now()
 where type = 'service_completed_final'
   and text_en = $old_en$Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. That was your last one, so all your free services are now completed. Thank you for riding with {business_name}; we are always here for your next service.
If you enjoyed our service, please rate us on Google: {google_review_link}$old_en$
   and text_bn = $old_bn$ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। এটিই ছিল শেষ ফ্রি সার্ভিস, তাই আপনার সব ফ্রি সার্ভিস এখন সম্পূর্ণ। {business_name}-এর সঙ্গে থাকার জন্য ধন্যবাদ; পরবর্তী সার্ভিসের জন্য আমরা সবসময় পাশে আছি।
আমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}$old_bn$;

commit;
