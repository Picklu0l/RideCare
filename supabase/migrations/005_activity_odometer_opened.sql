-- Odometer date, early (km-based) service due, opened WhatsApp/SMS tracking and the activity log
ALTER TABLE public.scooties ADD COLUMN IF NOT EXISTS km_updated_at date;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS km_triggered boolean NOT NULL DEFAULT false;
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS opened_at timestamptz,
  ADD COLUMN IF NOT EXISTS opened_channel text CHECK (opened_channel IN ('whatsapp', 'sms'));

CREATE TABLE IF NOT EXISTS public.activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  scooty_id uuid REFERENCES public.scooties(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('odometer', 'service_due_km', 'loan_added', 'emi_paid', 'loan_closed')),
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_log_customer_idx ON public.activity_log (customer_id, occurred_at DESC);

ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner full access on activity_log" ON public.activity_log
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_log;
