BEGIN;

CREATE SEQUENCE public.service_ticket_serial_seq AS bigint MAXVALUE 9007199254740991;

-- Continue numbering after existing orders, including orders imported before this migration.
WITH existing_serials AS (
  SELECT substring(ticket_code FROM '^SRV-[0-9]{4}-([0-9]+)$')::numeric AS serial
  FROM public.service_orders
), latest_serial AS (
  SELECT max(serial)::bigint AS serial
  FROM existing_serials
  WHERE serial BETWEEN 1 AND 9007199254740991
)
SELECT setval('public.service_ticket_serial_seq', coalesce(serial, 1), serial IS NOT NULL)
FROM latest_serial;

CREATE FUNCTION public.next_service_ticket_serial(p_ticket_prefix text)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  ticket_serial bigint;
  serial_text text;
BEGIN
  IF p_ticket_prefix IS NULL OR p_ticket_prefix !~ '^SRV-[0-9]{2}(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Invalid service ticket prefix' USING ERRCODE = '22023';
  END IF;

  LOOP
    ticket_serial := nextval('public.service_ticket_serial_seq');
    serial_text := ticket_serial::text;

    -- The seed runs after migrations and may already use a candidate code.
    IF NOT EXISTS (
      SELECT 1 FROM public.service_orders
      WHERE ticket_code = p_ticket_prefix || '-' || lpad(serial_text, greatest(3, length(serial_text)), '0')
    ) THEN
      RETURN ticket_serial;
    END IF;
  END LOOP;
END;
$$;

CREATE FUNCTION public.create_service_order(
  p_ticket_code text,
  p_tracking_token text,
  p_customer_name text,
  p_phone_wa text,
  p_device_name text,
  p_initial_complaint text,
  p_accessories text,
  p_photo_urls text[],
  p_actor_id uuid
)
RETURNS SETOF public.service_orders
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  saved_customer_id bigint;
  saved_order public.service_orders;
BEGIN
  INSERT INTO public.customers (name, phone_wa)
  VALUES (p_customer_name, p_phone_wa)
  ON CONFLICT (phone_wa) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO saved_customer_id;

  INSERT INTO public.service_orders (
    ticket_code, tracking_token, customer_id, device_name, initial_complaint, accessories
  ) VALUES (
    p_ticket_code, p_tracking_token, saved_customer_id, p_device_name, p_initial_complaint, p_accessories
  )
  RETURNING * INTO saved_order;

  INSERT INTO public.order_photos (order_id, photo_url, stage, uploaded_by)
  SELECT saved_order.id, photo.url, 'DROP_OFF', p_actor_id
  FROM unnest(p_photo_urls) AS photo(url);

  INSERT INTO public.status_logs (order_id, status, actor_type, actor_id)
  VALUES (saved_order.id, saved_order.status, 'ADMIN', p_actor_id);

  RETURN NEXT saved_order;
END;
$$;

CREATE FUNCTION public.transition_service_order(
  p_order_id bigint,
  p_expected_status text,
  p_target_status text,
  p_actor_type text,
  p_actor_id uuid,
  p_notes text,
  p_diagnosis text,
  p_estimated_price numeric,
  p_reminder_date date,
  p_pickup_deadline date,
  p_changed_at timestamptz
)
RETURNS SETOF public.service_orders
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  saved_order public.service_orders;
  is_confirmation boolean := p_target_status IN ('DISETUJUI', 'BATAL');
  is_quote boolean := p_target_status = 'PEMBAHASAN_HARGA';
  is_ready boolean := p_target_status IN ('SELESAI', 'PENGEMBALIAN');
BEGIN
  UPDATE public.service_orders AS orders
  SET status = p_target_status,
      technician_id = CASE WHEN p_target_status = 'PENGECEKAN' THEN p_actor_id ELSE orders.technician_id END,
      diagnosis = CASE WHEN is_quote THEN p_diagnosis ELSE orders.diagnosis END,
      estimated_price = CASE WHEN is_quote THEN p_estimated_price ELSE orders.estimated_price END,
      quote_sent_at = CASE WHEN is_quote THEN p_changed_at ELSE orders.quote_sent_at END,
      approval_source = CASE
        WHEN NOT is_confirmation THEN orders.approval_source
        WHEN p_actor_type = 'CUSTOMER' THEN 'WEB'
        WHEN p_actor_type = 'SYSTEM' THEN 'AUTO_TIMEOUT'
        ELSE 'MANUAL_WA'
      END,
      ready_at = CASE WHEN is_ready THEN p_changed_at ELSE orders.ready_at END,
      reminder_date = CASE WHEN is_ready THEN p_reminder_date ELSE orders.reminder_date END,
      pickup_deadline = CASE WHEN is_ready THEN p_pickup_deadline ELSE orders.pickup_deadline END,
      updated_at = p_changed_at
  WHERE orders.id = p_order_id
    AND orders.status = p_expected_status
    AND orders.status <> p_target_status
    AND (NOT is_confirmation OR orders.status = 'PEMBAHASAN_HARGA')
    AND (p_target_status <> 'SUDAH_DIAMBIL' OR orders.status <> 'SELESAI' OR orders.payment_status = 'PAID')
  RETURNING orders.* INTO saved_order;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.status_logs (order_id, status, actor_type, actor_id, notes, created_at)
  VALUES (saved_order.id, saved_order.status, p_actor_type, p_actor_id, p_notes, p_changed_at);

  RETURN NEXT saved_order;
END;
$$;

REVOKE ALL ON SEQUENCE public.service_ticket_serial_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SEQUENCE
  public.service_ticket_serial_seq, public.customers_id_seq, public.service_orders_id_seq,
  public.order_photos_id_seq, public.status_logs_id_seq
TO service_role;

GRANT SELECT ON public.customers, public.service_orders, public.order_photos, public.status_logs, public.payments TO service_role;
GRANT INSERT, UPDATE ON public.customers, public.service_orders TO service_role;
GRANT INSERT ON public.order_photos, public.status_logs TO service_role;

REVOKE ALL ON FUNCTION
  public.next_service_ticket_serial(text),
  public.create_service_order(text, text, text, text, text, text, text, text[], uuid),
  public.transition_service_order(bigint, text, text, text, uuid, text, text, numeric, date, date, timestamptz)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.next_service_ticket_serial(text),
  public.create_service_order(text, text, text, text, text, text, text, text[], uuid),
  public.transition_service_order(bigint, text, text, text, uuid, text, text, numeric, date, date, timestamptz)
TO service_role;

COMMIT;
