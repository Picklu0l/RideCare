-- 011: Web Push subscriptions for the daily check-in notification, plus an optional
-- email fallback switch. Additive and idempotent; no existing data is changed or removed.

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner full access on push_subscriptions" ON public.push_subscriptions;
CREATE POLICY "Owner full access on push_subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated USING (public.is_ridecare_owner()) WITH CHECK (public.is_ridecare_owner());

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS daily_email_fallback boolean NOT NULL DEFAULT false;
