-- 008: remember every channel used for a reminder (WhatsApp opened, SMS opened, email sent)
-- without touching its status. A reminder only leaves the active list when the owner
-- taps Mark sent or Skip. Additive and idempotent.

ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS channel_log jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Carry over the older single "opened" memory and email sends into the new log.
UPDATE public.reminders
SET channel_log = channel_log || jsonb_build_object(opened_channel, opened_at)
WHERE opened_at IS NOT NULL
  AND opened_channel IN ('whatsapp', 'sms')
  AND NOT (channel_log ? opened_channel);

UPDATE public.reminders
SET channel_log = channel_log || jsonb_build_object('email', sent_at)
WHERE status = 'sent'
  AND channel = 'email'
  AND sent_at IS NOT NULL
  AND NOT (channel_log ? 'email');
