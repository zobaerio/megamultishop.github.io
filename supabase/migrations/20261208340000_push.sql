-- Main roadmap step 15: PWA push notifications (offline fallback lives
-- in public/sw.js + public/offline.html — no DB needed for that half).
--
-- Audit basis (feature-audit-chatgpt-roadmap.md): §15 Notifications —
-- Push notifications ❌, Promotional notifications ❌; §24 Mobile App &
-- PWA — Push notifications ❌, Offline fallback page ❌. Build order
-- item 15 is "PWA push notifications + offline fallback".
--
-- DESIGN DECISIONS:
--   * Subscriptions are LOGGED-IN USERS ONLY (user_id NOT NULL). A push
--     subscription is a per-device credential tied to an account the
--     shop already trusts; guest subscriptions would let anyone inflate
--     the subscriber list and would give the admin composer an audience
--     it cannot attribute. Guests still get in-app notifications after
--     login and can enable push from My Account once signed in.
--   * VAPID: the PUBLIC key is config, not a secret — it lives in
--     site_settings as `vapid_public_key` (seeded below, ON CONFLICT DO
--     NOTHING) and the frontend hides all push UI while it is empty.
--     The PRIVATE key is NEVER stored in the database or the repo: the
--     owner sets it as the Supabase edge-function secret
--     WEB_PUSH_VAPID_PRIVATE_KEY, read only by supabase/functions/
--     send-push. Sending stays impossible until that secret exists.
--   * The matching private key for the seed below was generated
--     2026-12-08 and is held by the owner (see the Step 15 report) —
--     it appears NOWHERE in this migration.
--   * Keys are stored split (p256dh / auth) because that is what the
--     Web Push encryption (RFC 8291) consumes; endpoint is the natural
--     unique key (one row per browser subscription, whichever user
--     most recently subscribed on that browser wins via the upsert).

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx
  ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Own rows only: a customer manages exactly their own devices.
DROP POLICY IF EXISTS "Users can view their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can view their own push subscriptions" ON public.push_subscriptions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can add their own push subscriptions" ON public.push_subscriptions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can update their own push subscriptions" ON public.push_subscriptions
  FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users can delete their own push subscriptions" ON public.push_subscriptions
  FOR DELETE USING (auth.uid() = user_id);

-- Admins can see the real subscriber list/count for the composer.
DROP POLICY IF EXISTS "Admins can view all push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Admins can view all push subscriptions" ON public.push_subscriptions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Keep updated_at fresh (function exists since the base migration).
DROP TRIGGER IF EXISTS update_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER update_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- VAPID public key seed (public by design — it is the
-- applicationServerKey every browser subscribes with). The private
-- half lives only in the WEB_PUSH_VAPID_PRIVATE_KEY edge secret.
-- ---------------------------------------------------------------------
INSERT INTO public.site_settings (key, value) VALUES
  ('vapid_public_key', 'BI3sYRa66igd9Qqp1C0U5GVPoHGtMBxSWec2BEMyLszE8JDFioysABA9GT8i08ENAooWNSsPefmmMUjkHcg9mPk')
ON CONFLICT (key) DO NOTHING;
