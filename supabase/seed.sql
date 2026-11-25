-- Khusus pengembangan lokal. Kedua akun menggunakan sandi ServisDemo123!
begin;

insert into auth.users
  (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
   confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated',
       'authenticated', email, extensions.crypt('ServisDemo123!', extensions.gen_salt('bf')),
       now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('0dfb0e1d-f782-48c3-ac56-8645c89f669e', 'admin@example.test'),
  ('86611eec-3f4a-477c-970c-214c92b157df', 'teknisi@example.test')
) as staff(id, email)
on conflict (id) do nothing;

insert into auth.identities (user_id, provider_id, identity_data, provider, created_at, updated_at)
select id, id::text, jsonb_build_object('sub', id, 'email', email, 'email_verified', true),
       'email', now(), now()
from auth.users where id in ('0dfb0e1d-f782-48c3-ac56-8645c89f669e','86611eec-3f4a-477c-970c-214c92b157df')
on conflict (provider_id, provider) do nothing;

insert into public.users (id, name, email, role) values
  ('0dfb0e1d-f782-48c3-ac56-8645c89f669e', 'Admin Demo', 'admin@example.test', 'ADMIN'),
  ('86611eec-3f4a-477c-970c-214c92b157df', 'Teknisi Demo', 'teknisi@example.test', 'TECHNICIAN')
on conflict (id) do nothing;

insert into public.customers (name, phone_wa) values
  ('Rina Demo', '6281210000001'), ('Dimas Demo', '6281210000002')
on conflict (phone_wa) do nothing;

with inserted as (
  insert into public.service_orders (ticket_code, tracking_token, customer_id, device_name, initial_complaint)
  select sample.ticket, gen_random_uuid()::text, c.id, sample.device, sample.complaint
  from (values
    ('SRV-2611-001', '6281210000001', 'TV LED', 'Layar gelap saat dinyalakan'),
    ('SRV-2611-002', '6281210000002', 'Penanak nasi', 'Elemen pemanas tidak panas')
  ) as sample(ticket, phone, device, complaint)
  join public.customers c on c.phone_wa = sample.phone
  on conflict (ticket_code) do nothing
  returning id, status
)
insert into public.status_logs (order_id, status, actor_type, actor_id)
select id, status, 'ADMIN', '0dfb0e1d-f782-48c3-ac56-8645c89f669e' from inserted;

commit;
