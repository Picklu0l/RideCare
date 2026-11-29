-- 009: owner-chosen EMI day and "free service completed" message templates. Additive only.

-- Day of month every later EMI falls on (NULL keeps the finance company's fixed day).
ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS emi_day smallint;
ALTER TABLE public.loans
  DROP CONSTRAINT IF EXISTS loans_emi_day_range;
ALTER TABLE public.loans
  ADD CONSTRAINT loans_emi_day_range CHECK (emi_day IS NULL OR emi_day BETWEEN 1 AND 31);

-- Completion messages sent after each free service (rows already edited are left alone).
INSERT INTO public.templates (type, label, text_en, text_bn) VALUES
(
  'service_completed',
  'Free Service Completed (next service follows)',
  E'Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. Your next free service (#{next_service_number}) is due around {next_due_date} or at {next_km_target} km, whichever comes first. Ride safe — {business_name}.\nIf you enjoyed our service, please rate us on Google: {google_review_link}',
  E'ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। পরবর্তী ফ্রি সার্ভিস (#{next_service_number}) {next_due_date} নাগাদ অথবা {next_km_target} কিমি পূর্ণ হলে, যেটি আগে হয়। নিরাপদে যাত্রা করুন — {business_name}।\nআমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}'
),
(
  'service_completed_final',
  'Free Service Completed (last free service)',
  E'Thank you {customer_name}! Your {service_ordinal} free service for your {model} is complete. That was your last one, so all your free services are now completed. Thank you for riding with {business_name}; we are always here for your next service.\nIf you enjoyed our service, please rate us on Google: {google_review_link}',
  E'ধন্যবাদ {customer_name}! আপনার {model}-এর {service_ordinal_bn} ফ্রি সার্ভিস সম্পন্ন হয়েছে। এটিই ছিল শেষ ফ্রি সার্ভিস, তাই আপনার সব ফ্রি সার্ভিস এখন সম্পূর্ণ। {business_name}-এর সঙ্গে থাকার জন্য ধন্যবাদ; পরবর্তী সার্ভিসের জন্য আমরা সবসময় পাশে আছি।\nআমাদের সার্ভিস ভালো লাগলে অনুগ্রহ করে গুগলে রেটিং দিন: {google_review_link}'
)
ON CONFLICT (type) DO NOTHING;

-- create_delivery now stores the loan's emi_day (same signature, so grants are kept).
CREATE OR REPLACE FUNCTION public.create_delivery(
  p_customer jsonb,
  p_scooty jsonb,
  p_services jsonb,
  p_loan jsonb DEFAULT NULL,
  p_activity jsonb DEFAULT '[]'::jsonb,
  p_reminders jsonb DEFAULT '[]'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.customers (id, name, phone, email, address, notes, dob, created_at)
  VALUES (
    (p_customer->>'id')::uuid,
    p_customer->>'name',
    p_customer->>'phone',
    NULLIF(p_customer->>'email', ''),
    NULLIF(p_customer->>'address', ''),
    COALESCE(p_customer->>'notes', ''),
    NULLIF(p_customer->>'dob', '')::date,
    COALESCE((p_customer->>'created_at')::timestamptz, now())
  );

  INSERT INTO public.scooties (id, customer_id, model, delivery_date, last_km, km_updated_at, created_at)
  VALUES (
    (p_scooty->>'id')::uuid,
    (p_scooty->>'customer_id')::uuid,
    p_scooty->>'model',
    (p_scooty->>'delivery_date')::date,
    COALESCE((p_scooty->>'last_km')::integer, 0),
    NULLIF(p_scooty->>'km_updated_at', '')::date,
    COALESCE((p_scooty->>'created_at')::timestamptz, now())
  );

  IF jsonb_array_length(COALESCE(p_services, '[]'::jsonb)) > 0 THEN
    INSERT INTO public.services (
      id, scooty_id, number, due_date, km_target, status,
      done_date, km_at_service, charge, km_triggered, created_at
    )
    SELECT
      (s->>'id')::uuid,
      (s->>'scooty_id')::uuid,
      (s->>'number')::smallint,
      (s->>'due_date')::date,
      (s->>'km_target')::integer,
      COALESCE(s->>'status', 'pending'),
      NULLIF(s->>'done_date', '')::date,
      NULLIF(s->>'km_at_service', '')::integer,
      COALESCE((s->>'charge')::integer, 0),
      COALESCE((s->>'km_triggered')::boolean, false),
      COALESCE((s->>'created_at')::timestamptz, now())
    FROM jsonb_array_elements(p_services) AS s;
  END IF;

  IF p_loan IS NOT NULL AND p_loan <> 'null'::jsonb THEN
    INSERT INTO public.loans (
      id, customer_id, scooty_id, company, emi_amount,
      tenure_months, emis_paid, next_emi_date, emi_day, status, created_at
    )
    VALUES (
      (p_loan->>'id')::uuid,
      (p_loan->>'customer_id')::uuid,
      NULLIF(p_loan->>'scooty_id', '')::uuid,
      p_loan->>'company',
      COALESCE((p_loan->>'emi_amount')::integer, 0),
      COALESCE((p_loan->>'tenure_months')::smallint, 12),
      COALESCE((p_loan->>'emis_paid')::smallint, 0),
      (p_loan->>'next_emi_date')::date,
      NULLIF(p_loan->>'emi_day', '')::smallint,
      COALESCE(p_loan->>'status', 'active'),
      COALESCE((p_loan->>'created_at')::timestamptz, now())
    );
  END IF;

  IF jsonb_array_length(COALESCE(p_activity, '[]'::jsonb)) > 0 THEN
    INSERT INTO public.activity_log (id, customer_id, scooty_id, kind, title, detail, occurred_at)
    SELECT
      (a->>'id')::uuid,
      (a->>'customer_id')::uuid,
      NULLIF(a->>'scooty_id', '')::uuid,
      a->>'kind',
      a->>'title',
      COALESCE(a->>'detail', ''),
      COALESCE((a->>'occurred_at')::timestamptz, now())
    FROM jsonb_array_elements(p_activity) AS a
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF jsonb_array_length(COALESCE(p_reminders, '[]'::jsonb)) > 0 THEN
    INSERT INTO public.reminders (
      id, customer_id, type, ref_id, due_date, status,
      channel, sent_at, opened_at, opened_channel, message_text, created_at
    )
    SELECT
      (r->>'id')::uuid,
      (r->>'customer_id')::uuid,
      r->>'type',
      NULLIF(r->>'ref_id', '')::uuid,
      (r->>'due_date')::date,
      COALESCE(r->>'status', 'pending'),
      NULLIF(r->>'channel', ''),
      NULLIF(r->>'sent_at', '')::timestamptz,
      NULLIF(r->>'opened_at', '')::timestamptz,
      NULLIF(r->>'opened_channel', ''),
      r->>'message_text',
      COALESCE((r->>'created_at')::timestamptz, now())
    FROM jsonb_array_elements(p_reminders) AS r
    ON CONFLICT (type, ref_id, due_date) DO NOTHING;
  END IF;
END;
$$;
