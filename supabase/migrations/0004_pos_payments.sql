BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('qris-proofs', 'qris-proofs', false, 299999, ARRAY['image/webp', 'image/jpeg']);

CREATE INDEX idx_payments_paid_at ON public.payments (paid_at, id) WHERE status = 'PAID';
CREATE INDEX idx_status_logs_report ON public.status_logs (created_at, order_id)
  WHERE status IN ('SELESAI', 'SUDAH_DIAMBIL');
CREATE INDEX idx_service_orders_created_at ON public.service_orders (created_at);

-- Both payment entry points lock the order before touching its payment rows.
CREATE FUNCTION public.submit_qris_proof(p_tracking_token text, p_proof_path text)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  order_row public.service_orders;
BEGIN
  SELECT * INTO order_row FROM public.service_orders
  WHERE tracking_token = p_tracking_token FOR UPDATE;

  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'Tiket servis tidak ditemukan.';
  END IF;

  IF order_row.status <> 'SELESAI' OR order_row.payment_status <> 'UNPAID' THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Tiket ini tidak lagi menerima bukti pembayaran.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.payments
    WHERE order_id = order_row.id AND method = 'QRIS' AND status = 'PENDING'
  ) THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Bukti QRIS sudah menunggu verifikasi kasir.';
  END IF;

  INSERT INTO public.payments (order_id, amount, method, status, proof_image_url)
  VALUES (order_row.id, order_row.estimated_price, 'QRIS', 'PENDING', p_proof_path);
END;
$$;

CREATE FUNCTION public.record_pos_payment(
  p_order_id bigint, p_method text, p_amount numeric, p_payment_id bigint,
  p_mark_as_picked_up boolean, p_actor_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  order_row public.service_orders;
  payment_row public.payments;
  paid_time timestamptz;
BEGIN
  SELECT * INTO order_row FROM public.service_orders WHERE id = p_order_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE SQLSTATE 'PT404' USING MESSAGE = 'Order servis tidak ditemukan.';
  END IF;

  IF order_row.status <> 'SELESAI' OR order_row.payment_status <> 'UNPAID'
    OR EXISTS (SELECT 1 FROM public.payments WHERE order_id = p_order_id AND status = 'PAID') THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Tiket ini tidak lagi dapat dilunasi.';
  END IF;

  IF p_amount IS DISTINCT FROM order_row.estimated_price THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Nominal pembayaran harus sama dengan tagihan servis.';
  END IF;

  paid_time := clock_timestamp();
  IF p_method = 'QRIS' THEN
    UPDATE public.payments
    SET status = 'PAID', verified_by = p_actor_id, paid_at = paid_time
    WHERE id = p_payment_id AND order_id = p_order_id AND method = 'QRIS' AND status = 'PENDING'
      AND proof_image_url IS NOT NULL AND amount = p_amount
    RETURNING * INTO payment_row;

    IF NOT FOUND THEN
      RAISE SQLSTATE 'PT409' USING MESSAGE = 'Bukti QRIS sudah berubah atau tidak tersedia.';
    END IF;
  ELSIF p_method = 'CASH' THEN
    INSERT INTO public.payments (order_id, amount, method, status, verified_by, paid_at)
    VALUES (p_order_id, p_amount, 'CASH', 'PAID', p_actor_id, paid_time)
    RETURNING * INTO payment_row;
  ELSE
    RAISE SQLSTATE 'PT400' USING MESSAGE = 'Metode pembayaran tidak valid.';
  END IF;

  UPDATE public.payments SET status = 'EXPIRED'
  WHERE order_id = p_order_id AND status = 'PENDING';

  UPDATE public.service_orders
  SET payment_status = 'PAID', updated_at = paid_time
  WHERE id = p_order_id RETURNING * INTO order_row;

  IF p_mark_as_picked_up THEN
    SELECT * INTO STRICT order_row FROM public.transition_service_order(
      p_order_id, 'SELESAI', 'SUDAH_DIAMBIL', 'ADMIN', p_actor_id,
      NULL, NULL, NULL, NULL, NULL, paid_time
    );
  END IF;

  RETURN jsonb_build_object('order', to_jsonb(order_row), 'payment', to_jsonb(payment_row) - 'proof_image_url');
END;
$$;

CREATE FUNCTION public.daily_pos_report(p_date date)
RETURNS jsonb
LANGUAGE sql STABLE
SET search_path = ''
AS $$
  WITH limits AS (
    SELECT p_date::timestamp AT TIME ZONE 'Asia/Jakarta' AS day_start,
      (p_date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta' AS day_end
  ), paid AS (
    SELECT p.id::text AS id, p.order_id::text AS order_id, p.paid_at, p.amount, p.method,
      o.ticket_code, o.device_name, c.name AS customer_name
    FROM public.payments p
    JOIN public.service_orders o ON o.id = p.order_id
    JOIN public.customers c ON c.id = o.customer_id
    CROSS JOIN limits
    WHERE p.status = 'PAID' AND p.paid_at >= day_start AND p.paid_at < day_end
  ), activity AS (
    SELECT count(DISTINCT order_id) FILTER (WHERE status = 'SELESAI') AS completed,
      count(DISTINCT order_id) FILTER (WHERE status = 'SUDAH_DIAMBIL') AS picked_up,
      count(DISTINCT order_id) AS completed_or_picked_up
    FROM public.status_logs CROSS JOIN limits
    WHERE status IN ('SELESAI', 'SUDAH_DIAMBIL') AND created_at >= day_start AND created_at < day_end
  ), intake AS (
    SELECT count(*) AS received FROM public.service_orders CROSS JOIN limits
    WHERE created_at >= day_start AND created_at < day_end
  )
  SELECT jsonb_build_object(
    'date', p_date,
    'totalCash', coalesce(sum(amount) FILTER (WHERE method = 'CASH'), 0),
    'totalQris', coalesce(sum(amount) FILTER (WHERE method = 'QRIS'), 0),
    'totalRevenue', coalesce(sum(amount), 0),
    'ordersReceived', (SELECT received FROM intake),
    'ordersCompleted', (SELECT completed FROM activity),
    'ordersPickedUp', (SELECT picked_up FROM activity),
    'ordersCompletedOrPickedUp', (SELECT completed_or_picked_up FROM activity),
    'transactions', coalesce(jsonb_agg(to_jsonb(paid) ORDER BY paid_at DESC, id::bigint DESC), '[]'::jsonb)
  ) FROM paid;
$$;

GRANT INSERT, UPDATE ON public.payments TO service_role;
GRANT USAGE ON SEQUENCE public.payments_id_seq TO service_role;

REVOKE ALL ON FUNCTION public.submit_qris_proof(text, text),
  public.record_pos_payment(bigint, text, numeric, bigint, boolean, uuid),
  public.daily_pos_report(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_qris_proof(text, text),
  public.record_pos_payment(bigint, text, numeric, bigint, boolean, uuid),
  public.daily_pos_report(date) TO service_role;

COMMIT;
