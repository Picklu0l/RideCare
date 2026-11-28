-- Loans: company choice, EMI amount, tenure, progress and auto-close
ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS emi_amount integer NOT NULL DEFAULT 0 CHECK (emi_amount >= 0),
  ADD COLUMN IF NOT EXISTS tenure_months smallint NOT NULL DEFAULT 12 CHECK (tenure_months BETWEEN 1 AND 120),
  ADD COLUMN IF NOT EXISTS emis_paid smallint NOT NULL DEFAULT 0 CHECK (emis_paid >= 0),
  ADD COLUMN IF NOT EXISTS start_date date;

UPDATE public.loans SET start_date = created_at::date WHERE start_date IS NULL;
ALTER TABLE public.loans ALTER COLUMN start_date SET NOT NULL;
ALTER TABLE public.loans ALTER COLUMN start_date SET DEFAULT CURRENT_DATE;

ALTER TABLE public.loans DROP CONSTRAINT IF EXISTS loans_emis_paid_within_tenure;
ALTER TABLE public.loans ADD CONSTRAINT loans_emis_paid_within_tenure CHECK (emis_paid <= tenure_months);

-- Existing finance names map to the two supported companies
UPDATE public.loans SET company = 'Bajaj Finance' WHERE company ILIKE 'bajaj%';
UPDATE public.loans SET company = 'Akasa Finance' WHERE company ILIKE 'akasa%';

-- EMI reminder templates now include amount, company and progress (English then Bengali)
UPDATE public.templates SET text_en = 'EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} ({reg_no}) is coming up in 3 days on {emi_date}. Please keep your account funded to avoid late charges.', text_bn = '{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) আগামী ৩ দিনের মধ্যে {emi_date} তারিখে রয়েছে। লেট চার্জ এড়াতে অ্যাকাউন্টে ব্যালেন্স রাখুন।', updated_at = now() WHERE type = 'emi_3d';
UPDATE public.templates SET text_en = 'EMI Reminder from {business_name}: Your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} ({reg_no}) is due tomorrow ({emi_date}). Please ensure sufficient balance.', text_bn = '{business_name} থেকে EMI রিমাইন্ডার: আপনার {model} ({reg_no})-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) আগামীকাল ({emi_date})। অনুগ্রহ করে অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স রাখুন।', updated_at = now() WHERE type = 'emi_1d';
UPDATE public.templates SET text_en = 'Hello {customer_name}, your {company} loan EMI of {emi_amount} (EMI {emi_no} of {tenure}) for {model} ({reg_no}) is due today ({emi_date}). Thank you!', text_bn = 'নমস্কার {customer_name}, আপনার {model} ({reg_no})-এর {company} লোনের {emi_amount} EMI ({tenure}টির মধ্যে {emi_no} নম্বর) আজ ({emi_date}) নির্ধারিত। ধন্যবাদ!', updated_at = now() WHERE type = 'emi_due';
