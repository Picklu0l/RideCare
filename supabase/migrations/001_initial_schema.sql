-- RideCare Version 1: Initial Schema, RLS (Single-Owner), Indexes, and Realtime

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Single-owner guard table
CREATE TABLE IF NOT EXISTS public.owner_config (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.owner_config ENABLE ROW LEVEL SECURITY;

-- Automatically register the very first Supabase Auth user as the sole RideCare owner
CREATE OR REPLACE FUNCTION public.claim_first_ridecare_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.owner_config) THEN
    INSERT INTO public.owner_config (owner_id) VALUES (NEW.id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_claim_owner ON auth.users;
CREATE TRIGGER on_auth_user_created_claim_owner
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.claim_first_ridecare_owner();

CREATE OR REPLACE FUNCTION public.is_ridecare_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.owner_config WHERE owner_id = auth.uid()
  );
$$;

CREATE POLICY "Owner can read own config"
  ON public.owner_config
  FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

-- 2. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  email text,
  address text,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customers_name_idx ON public.customers (name);
CREATE INDEX IF NOT EXISTS customers_phone_idx ON public.customers (phone);

-- 3. Scooties
CREATE TABLE IF NOT EXISTS public.scooties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  model text NOT NULL,
  reg_no text NOT NULL DEFAULT '',
  chassis_no text NOT NULL DEFAULT '',
  delivery_date date NOT NULL,
  last_km integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS scooties_customer_id_idx ON public.scooties (customer_id);
CREATE INDEX IF NOT EXISTS scooties_reg_no_idx ON public.scooties (reg_no);
CREATE INDEX IF NOT EXISTS scooties_chassis_no_idx ON public.scooties (chassis_no);
CREATE INDEX IF NOT EXISTS scooties_delivery_date_idx ON public.scooties (delivery_date);

-- 4. Services (3 free services per scooty; 10-day grace; Rs 100 void charge after grace)
CREATE TABLE IF NOT EXISTS public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scooty_id uuid NOT NULL REFERENCES public.scooties(id) ON DELETE CASCADE,
  number smallint NOT NULL CHECK (number BETWEEN 1 AND 3),
  due_date date NOT NULL,
  km_target integer NOT NULL CHECK (km_target IN (500, 1000, 1500)),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'void', 'paid')),
  done_date date,
  km_at_service integer,
  charge integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scooty_id, number)
);

CREATE INDEX IF NOT EXISTS services_scooty_id_idx ON public.services (scooty_id);
CREATE INDEX IF NOT EXISTS services_status_due_idx ON public.services (status, due_date);

-- 5. Loans (EMI date reminders only; no amount/remaining tracking per owner)
CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  scooty_id uuid REFERENCES public.scooties(id) ON DELETE SET NULL,
  company text NOT NULL,
  loan_ref_id text NOT NULL DEFAULT '',
  emi_day smallint NOT NULL CHECK (emi_day BETWEEN 1 AND 31),
  next_emi_date date NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loans_customer_id_idx ON public.loans (customer_id);
CREATE INDEX IF NOT EXISTS loans_status_next_emi_idx ON public.loans (status, next_emi_date);

-- 6. Reminders
CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  type text NOT NULL,
  ref_id uuid,
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'skipped')),
  channel text CHECK (channel IN ('whatsapp', 'sms', 'email')),
  sent_at timestamptz,
  message_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reminders_customer_id_idx ON public.reminders (customer_id);
CREATE INDEX IF NOT EXISTS reminders_status_due_idx ON public.reminders (status, due_date);
CREATE UNIQUE INDEX IF NOT EXISTS reminders_cron_dedupe_idx
  ON public.reminders (type, ref_id, due_date)
  WHERE ref_id IS NOT NULL;

-- 7. Bilingual Message Templates (English + Bengali)
CREATE TABLE IF NOT EXISTS public.templates (
  type text PRIMARY KEY,
  label text NOT NULL,
  text_en text NOT NULL,
  text_bn text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Settings (single-row configuration)
CREATE TABLE IF NOT EXISTS public.settings (
  id text PRIMARY KEY DEFAULT 'default',
  owner_name text NOT NULL DEFAULT 'Owner',
  business_name text NOT NULL DEFAULT 'RideCare Motors',
  owner_phone text NOT NULL DEFAULT '',
  sender_email text NOT NULL DEFAULT '',
  google_review_link text NOT NULL DEFAULT '',
  booking_link text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Row Level Security locked strictly to the single RideCare owner
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scooties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner full access on customers" ON public.customers
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

CREATE POLICY "Owner full access on scooties" ON public.scooties
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

CREATE POLICY "Owner full access on services" ON public.services
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

CREATE POLICY "Owner full access on loans" ON public.loans
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

CREATE POLICY "Owner full access on reminders" ON public.reminders
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

CREATE POLICY "Owner full access on templates" ON public.templates
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

CREATE POLICY "Owner full access on settings" ON public.settings
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

-- 10. Enable Supabase Realtime for cross-device sync
ALTER PUBLICATION supabase_realtime ADD TABLE public.customers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.scooties;
ALTER PUBLICATION supabase_realtime ADD TABLE public.services;
ALTER PUBLICATION supabase_realtime ADD TABLE public.loans;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reminders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.templates;
ALTER PUBLICATION supabase_realtime ADD TABLE public.settings;
