-- Email sending (Gmail SMTP) was removed; the sender address is no longer used.
ALTER TABLE public.settings DROP COLUMN IF EXISTS sender_email;
