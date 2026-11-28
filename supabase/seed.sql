-- Optional sample seed data for RideCare Supabase testing.
-- Run after 001_initial_schema.sql and 002_seed_templates_and_settings.sql.

DO $$
DECLARE
  c1 uuid := gen_random_uuid();
  c2 uuid := gen_random_uuid();
  c3 uuid := gen_random_uuid();
  s1 uuid := gen_random_uuid();
  s2 uuid := gen_random_uuid();
  s3 uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.customers (id, name, phone, email, address, notes) VALUES
    (c1, 'Subhajit Chatterjee', '+919831044512', 'subhajit.c@example.com', 'Salt Lake Sector II, Kolkata', 'Prefers morning service slots'),
    (c2, 'Ananya Roy', '+919874512390', 'ananya.roy@example.com', 'Behala Chowrasta, Kolkata', 'First scooty buyer'),
    (c3, 'Debashis Mondal', '+919748231109', NULL, 'Barasat Colony More', 'No email on file; contact via WhatsApp');

  INSERT INTO public.scooties (id, customer_id, model, reg_no, chassis_no, delivery_date, last_km, notes) VALUES
    (s1, c1, 'Honda Activa 6G', 'WB 02 AQ 4821', 'ME4JF505AMK112233', CURRENT_DATE - INTERVAL '30 days', 460, 'Matte Axis Grey'),
    (s2, c2, 'TVS Jupiter 125', 'WB 06 T 9104', 'MD626BG49N1K88210', CURRENT_DATE - INTERVAL '42 days', 620, 'Dawn Orange'),
    (s3, c3, 'Suzuki Access 125', 'WB 24 AC 3319', 'MB8DP11ALN8300412', CURRENT_DATE, 12, 'Pearl Mirage White');

  INSERT INTO public.services (scooty_id, number, due_date, km_target, status, charge) VALUES
    (s1, 1, CURRENT_DATE, 500, 'pending', 0),
    (s1, 2, CURRENT_DATE + INTERVAL '30 days', 1000, 'pending', 0),
    (s1, 3, CURRENT_DATE + INTERVAL '60 days', 1500, 'pending', 0),
    (s2, 1, CURRENT_DATE - INTERVAL '12 days', 500, 'void', 100),
    (s2, 2, CURRENT_DATE + INTERVAL '18 days', 1000, 'pending', 0),
    (s2, 3, CURRENT_DATE + INTERVAL '48 days', 1500, 'pending', 0),
    (s3, 1, CURRENT_DATE + INTERVAL '30 days', 500, 'pending', 0),
    (s3, 2, CURRENT_DATE + INTERVAL '60 days', 1000, 'pending', 0),
    (s3, 3, CURRENT_DATE + INTERVAL '90 days', 1500, 'pending', 0);

  INSERT INTO public.loans (customer_id, scooty_id, company, loan_ref_id, emi_amount, tenure_months, emis_paid, start_date, emi_day, next_emi_date, status) VALUES
    (c1, s1, 'Bajaj Finance', '', 3200, 12, 2, (CURRENT_DATE - INTERVAL '2 months')::date, EXTRACT(DAY FROM CURRENT_DATE + INTERVAL '1 day')::smallint, (CURRENT_DATE + INTERVAL '1 day')::date, 'active'),
    (c2, s2, 'Akasa Finance', '', 5100, 24, 7, (CURRENT_DATE - INTERVAL '7 months')::date, EXTRACT(DAY FROM CURRENT_DATE)::smallint, CURRENT_DATE, 'active');
END $$;
