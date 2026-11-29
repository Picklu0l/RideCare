-- 006: remove registration/chassis numbers and other unused fields, fix EMI dates per
-- finance company, and replace the three EMI reminders with one.

-- Active loans on a fixed-date company move to that company's EMI day.
UPDATE public.loans l
SET next_emi_date = CASE
    WHEN make_date(EXTRACT(YEAR FROM l.next_emi_date)::int, EXTRACT(MONTH FROM l.next_emi_date)::int, d.emi_day) >= l.next_emi_date
      THEN make_date(EXTRACT(YEAR FROM l.next_emi_date)::int, EXTRACT(MONTH FROM l.next_emi_date)::int, d.emi_day)
    ELSE (make_date(EXTRACT(YEAR FROM l.next_emi_date)::int, EXTRACT(MONTH FROM l.next_emi_date)::int, d.emi_day) + INTERVAL '1 month')::date
  END
FROM (VALUES ('Bajaj Finance', 1), ('Akasa Finance', 5)) AS d(company, emi_day)
WHERE l.company = d.company AND l.status = 'active';

-- Pending reminders whose text embeds a registration number are rebuilt by the daily check.
DELETE FROM public.reminders r
USING public.scooties s
WHERE r.status = 'pending'
  AND s.customer_id = r.customer_id
  AND s.reg_no <> ''
  AND (r.message_text LIKE '%' || s.reg_no || '%');

DROP INDEX IF EXISTS public.scooties_reg_no_idx;
DROP INDEX IF EXISTS public.scooties_chassis_no_idx;
ALTER TABLE public.scooties
  DROP COLUMN IF EXISTS reg_no,
  DROP COLUMN IF EXISTS chassis_no,
  DROP COLUMN IF EXISTS notes;

ALTER TABLE public.loans
  DROP COLUMN IF EXISTS loan_ref_id,
  DROP COLUMN IF EXISTS start_date,
  DROP COLUMN IF EXISTS emi_day;

ALTER TABLE public.settings DROP COLUMN IF EXISTS owner_phone;

-- Old EMI reminders (3 days, 1 day, due day) and their templates.
DELETE FROM public.reminders WHERE type IN ('emi_3d', 'emi_1d', 'emi_due');
DELETE FROM public.templates WHERE type IN ('emi_3d', 'emi_1d', 'emi_due');

INSERT INTO public.templates (type, label, text_en, text_bn, updated_at) VALUES (
  'emi_reminder',
  'Loan EMI Reminder',
  'EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} is due on {emi_date}. Please keep your account funded to avoid late charges.',
  '{business_name} থেকে EMI রিমাইন্ডার: আপনার {model}-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) {emi_date} তারিখে নির্ধারিত। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।',
  now()
)
ON CONFLICT (type) DO UPDATE
  SET label = EXCLUDED.label,
      text_en = EXCLUDED.text_en,
      text_bn = EXCLUDED.text_bn,
      updated_at = now();

-- Registration number placeholder is gone from every template.
UPDATE public.templates
SET text_en = replace(text_en, ' ({reg_no})', ''),
    text_bn = replace(text_bn, ' ({reg_no})', '')
WHERE text_en LIKE '%{reg_no}%' OR text_bn LIKE '%{reg_no}%';
