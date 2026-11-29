-- 007: Owner-claim race hardening, atomic delivery RPC, full reminder dedupe index,
-- one-active-loan index, customer DOB + birthday/festival wish templates, and cleanup.

-- 1. Enforce at most one owner row in owner_config and serialize first-owner claim
ALTER TABLE public.owner_config
  ADD COLUMN IF NOT EXISTS singleton boolean NOT NULL DEFAULT true;

ALTER TABLE public.owner_config
  DROP CONSTRAINT IF EXISTS owner_config_singleton_true;
ALTER TABLE public.owner_config
  ADD CONSTRAINT owner_config_singleton_true CHECK (singleton = true);

CREATE UNIQUE INDEX IF NOT EXISTS owner_config_singleton_idx
  ON public.owner_config (singleton);

CREATE OR REPLACE FUNCTION public.claim_first_ridecare_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(842910421);
  IF NOT EXISTS (SELECT 1 FROM public.owner_config) THEN
    INSERT INTO public.owner_config (owner_id, singleton)
    VALUES (NEW.id, true)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- 2. Customer DOB for birthday wishes
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS dob date;

-- 3. Enforce at most one active loan per customer (preserve older rows by closing duplicates if any)
WITH ranked_active AS (
  SELECT id,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC, id DESC) AS rn
  FROM public.loans
  WHERE status = 'active'
)
UPDATE public.loans l
SET status = 'closed'
FROM ranked_active r
WHERE l.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS loans_one_active_per_customer_idx
  ON public.loans (customer_id)
  WHERE status = 'active';

-- 4. Replace partial reminder dedupe index with full index (NULLS DISTINCT)
--    so PostgREST ON CONFLICT (type, ref_id, due_date) works natively without 42P10.
DROP INDEX IF EXISTS public.reminders_cron_dedupe_idx;
CREATE UNIQUE INDEX IF NOT EXISTS reminders_dedupe_idx
  ON public.reminders (type, ref_id, due_date);

-- Remove redundant pending booking_link reminders (service_due already carries {booking_link})
DELETE FROM public.reminders
WHERE type = 'booking_link' AND status = 'pending';

-- Clear unedited seeded placeholder links so fake example.com URLs are never sent to customers
UPDATE public.settings
SET booking_link = ''
WHERE booking_link = 'https://ridecare-motors.example.com/book';

UPDATE public.settings
SET google_review_link = ''
WHERE google_review_link = 'https://g.page/r/ridecare-motors/review';

-- 5. Expand activity_log kinds for undo/edit/wishes
ALTER TABLE public.activity_log
  DROP CONSTRAINT IF EXISTS activity_log_kind_check;
ALTER TABLE public.activity_log
  ADD CONSTRAINT activity_log_kind_check
  CHECK (
    kind IN (
      'odometer',
      'service_due_km',
      'loan_added',
      'emi_paid',
      'loan_closed',
      'service_undone',
      'loan_edited',
      'wish_scheduled'
    )
  );

-- 6. Seed Birthday & Festival Wish templates (EN first, BN second)
INSERT INTO public.templates (type, label, text_en, text_bn) VALUES
(
  'birthday_wish',
  'Birthday Wish',
  'Happy Birthday {customer_name}! Wishing you joy, good health and many safe miles on your {model} from all of us at {business_name}.',
  'শুভ জন্মদিন {customer_name}! {business_name}-এর পক্ষ থেকে আপনার সুস্বাস্থ্য, আনন্দ এবং আপনার {model}-এ নিরাপদ যাত্রার শুভেচ্ছা রইল।'
),
(
  'festival_wish',
  'Festival Wish',
  'Warm festive wishes to you and your family, {customer_name}! Ride safe and celebrate with joy — {business_name}.',
  'নমস্কার {customer_name}, আপনাকে ও আপনার পরিবারকে জানাই উৎসবের আন্তরিক শুভেচ্ছা! নিরাপদে যাত্রা করুন — {business_name}।'
)
ON CONFLICT (type) DO NOTHING;

-- 7. Atomic create_delivery RPC (SECURITY INVOKER so RLS is_ridecare_owner() applies)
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
      tenure_months, emis_paid, next_emi_date, status, created_at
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
