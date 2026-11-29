-- 012: atomic JSONB merge for reminder channel_log + clear seeded placeholder sender_email.
-- Additive and idempotent.

CREATE OR REPLACE FUNCTION public.merge_reminder_channel_log(
  p_ids uuid[],
  p_channel text,
  p_used_at timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN;
  END IF;
  IF p_channel NOT IN ('whatsapp', 'sms', 'email') THEN
    RAISE EXCEPTION 'Invalid reminder channel: %', p_channel;
  END IF;

  UPDATE public.reminders
  SET channel_log = COALESCE(channel_log, '{}'::jsonb) || jsonb_build_object(p_channel, p_used_at)
  WHERE id = ANY(p_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.merge_reminder_channel_log(uuid[], text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_reminder_channel_log(uuid[], text, timestamptz) TO authenticated, service_role;

UPDATE public.settings
SET sender_email = ''
WHERE lower(trim(sender_email)) = 'ridecare.motors@gmail.com';
