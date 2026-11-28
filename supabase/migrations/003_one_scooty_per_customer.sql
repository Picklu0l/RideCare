-- One scooty per customer. If a customer already has several, keep the newest delivery.
DELETE FROM public.scooties s
USING public.scooties newer
WHERE s.customer_id = newer.customer_id
  AND (s.delivery_date, s.created_at, s.id) < (newer.delivery_date, newer.created_at, newer.id);

CREATE UNIQUE INDEX IF NOT EXISTS scooties_one_per_customer_idx
  ON public.scooties (customer_id);
