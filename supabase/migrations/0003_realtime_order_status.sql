-- Include the previous status so reminder-only updates cannot produce a decision notification.
ALTER TABLE public.service_orders REPLICA IDENTITY FULL;
