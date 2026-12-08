-- Variant clarity: the exact gallery image the customer picked at order time.
-- Applied directly to the live DB on 2026-12-08; recorded here so the repo's
-- migration history matches live. Shown in admin order detail, invoice,
-- TrackOrder, MyAccount orders, and the WhatsApp order message.
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS selected_image TEXT;
