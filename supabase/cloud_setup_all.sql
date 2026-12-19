-- Jalankan seluruh isi file ini sekali di SQL Editor proyek Supabase Cloud baru.

-- migrations/0001_init.sql
BEGIN;

-- 1. Tabel Pengguna Staf (Admin & Teknisi)
-- id dihubungkan dengan auth.users(id) Supabase Auth
CREATE TABLE users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'TECHNICIAN')),
  fcm_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Customer
CREATE TABLE customers (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone_wa VARCHAR(20) UNIQUE NOT NULL, -- Format wajib: 628xxxxxxxxxx
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Order Servis
CREATE TABLE service_orders (
  id BIGSERIAL PRIMARY KEY,
  ticket_code VARCHAR(30) UNIQUE NOT NULL,         -- Contoh: SRV-2611-001
  tracking_token VARCHAR(64) UNIQUE NOT NULL,      -- Random hex/UUID untuk URL /track/[token]
  customer_id BIGINT NOT NULL REFERENCES customers(id),
  technician_id UUID REFERENCES users(id),

  -- Info Unit
  device_name VARCHAR(150) NOT NULL,
  initial_complaint TEXT NOT NULL,
  accessories TEXT,

  -- Diagnosa, Harga & Status
  diagnosis TEXT,
  estimated_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status VARCHAR(30) NOT NULL DEFAULT 'BELUM_DIKERJAKAN' CHECK (
    status IN (
      'BELUM_DIKERJAKAN', 'PENGECEKAN', 'PEMBAHASAN_HARGA',
      'DISETUJUI', 'DALAM_PENGERJAAN', 'SELESAI',
      'BATAL', 'PENGEMBALIAN', 'SUDAH_DIAMBIL', 'KEDALUWARSA'
    )
  ),
  approval_source VARCHAR(20) CHECK (
    approval_source IN ('WEB', 'MANUAL_WA', 'AUTO_TIMEOUT')
  ),

  -- Kontrol Cron Job & Tenggat Waktu
  quote_sent_at TIMESTAMPTZ,
  quote_reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  ready_at TIMESTAMPTZ,
  reminder_date DATE,                              -- Hari kerja ke-4 (skip Minggu)
  pickup_deadline DATE,                            -- Hari kerja ke-5 (skip Minggu)
  reminder_day4_sent BOOLEAN NOT NULL DEFAULT FALSE,

  -- Ringkasan Pembayaran POS
  payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID' CHECK (
    payment_status IN ('UNPAID', 'PAID')
  ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel Foto Kondisi Barang
CREATE TABLE order_photos (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  photo_url TEXT NOT NULL,
  stage VARCHAR(20) NOT NULL DEFAULT 'DROP_OFF' CHECK (
    stage IN ('DROP_OFF', 'AFTER_REPAIR')
  ),
  uploaded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabel Riwayat Timeline Status
CREATE TABLE status_logs (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL,
  actor_type VARCHAR(20) NOT NULL CHECK (
    actor_type IN ('ADMIN', 'TECHNICIAN', 'CUSTOMER', 'SYSTEM')
  ),
  actor_id UUID,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Tabel Pembayaran POS
CREATE TABLE payments (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  amount NUMERIC(12, 2) NOT NULL,
  method VARCHAR(20) NOT NULL CHECK (method IN ('CASH', 'QRIS')),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'PAID', 'EXPIRED')
  ),
  qris_reference_id VARCHAR(100),                  -- Opsional jika QRIS dinamis
  proof_image_url TEXT,                            -- Bukti bayar jika QRIS statis
  verified_by UUID REFERENCES users(id),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index untuk performa query antrean, tracking, dan cron job
CREATE INDEX idx_service_orders_status ON service_orders(status);
CREATE INDEX idx_service_orders_tracking_token ON service_orders(tracking_token);
CREATE INDEX idx_service_orders_pickup_deadline ON service_orders(pickup_deadline);
CREATE INDEX idx_service_orders_quote_sent_at ON service_orders(quote_sent_at);
CREATE INDEX idx_status_logs_order_id ON status_logs(order_id);
CREATE INDEX idx_order_photos_order_id ON order_photos(order_id);
CREATE INDEX idx_payments_order_id ON payments(order_id);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE status_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.users, public.service_orders TO authenticated;
CREATE POLICY read_own_profile ON public.users FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY staff_read_orders ON public.service_orders FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.users WHERE id = (SELECT auth.uid())));

INSERT INTO storage.buckets (id, name, public) VALUES ('order-photos', 'order-photos', true);
CREATE POLICY staff_upload_photos ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'order-photos' AND EXISTS (
    SELECT 1 FROM public.users WHERE id = (SELECT auth.uid()) AND role IN ('ADMIN', 'TECHNICIAN')
  ));

ALTER PUBLICATION supabase_realtime ADD TABLE public.service_orders;

COMMIT;

-- migrations/0002_order_workflow.sql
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

-- migrations/0003_realtime_order_status.sql
-- Include the previous status so reminder-only updates cannot produce a decision notification.
ALTER TABLE public.service_orders REPLICA IDENTITY FULL;

-- migrations/0004_pos_payments.sql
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

-- Akses Data API di Supabase Cloud untuk provisioning profil staf dari server.
GRANT SELECT, INSERT, UPDATE ON public.users TO service_role;
