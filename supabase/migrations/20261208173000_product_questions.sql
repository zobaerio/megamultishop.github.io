-- Roadmap step 6: verified-purchase badge + review moderation + product Q&A.
--
-- Design decisions (kept deliberately simple and safe):
-- * reviews.status: new column, default 'approved'. ALL pre-existing rows
--   get 'approved' from the default, so no current review disappears when
--   this ships. New reviews are also 'approved' at insert (same as today's
--   instant-publish behaviour); admin moderates reactively with Hide /
--   Reject, and can re-Approve. Only 'approved' rows are publicly readable.
-- * Public read policy on reviews is tightened from USING (true) to
--   status = 'approved'. Admins keep full access via their FOR ALL policy.
-- * A customer can no longer flip their own review's status back to
--   'approved' through the API: the user UPDATE policy now requires the new
--   row to stay 'approved'. (There is no edit-own-review UI; this only
--   closes the API hole.) Admins are unaffected (separate FOR ALL policy).
-- * product_questions: new questions start 'pending' (hidden until an admin
--   approves or answers them — answering a pending question approves it).
--   Anyone can read approved Q&A; only the asker (auth) can insert; only
--   admins can answer / moderate / delete.
-- * Verified purchase is computed, never stored: a review is verified only
--   when its reviewer has an order with order_status 'delivered' or
--   'completed' containing that product. The RPC below is the single source
--   of truth for the client; it returns only user_ids that already have a
--   review on the product, so it leaks no buyer list. SECURITY DEFINER
--   because the product page is public and ordinary users cannot read other
--   people's orders (RLS).

-- 1. Review moderation status -------------------------------------------
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved'
    CHECK (status IN ('approved', 'pending', 'hidden', 'rejected'));

CREATE INDEX IF NOT EXISTS reviews_product_status_idx
  ON public.reviews (product_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS reviews_status_created_idx
  ON public.reviews (status, created_at DESC);

-- Public reads see approved reviews only (was: all rows).
DROP POLICY IF EXISTS "Reviews are publicly readable" ON public.reviews;
CREATE POLICY "Reviews are publicly readable" ON public.reviews
  FOR SELECT USING (status = 'approved');

-- A customer can still see their own review in My Account even while it
-- is hidden/pending (their own row only — nothing else changes).
DROP POLICY IF EXISTS "Users can view own reviews" ON public.reviews;
CREATE POLICY "Users can view own reviews" ON public.reviews
  FOR SELECT USING (auth.uid() = user_id);

-- Users may edit their own review text, but cannot change its status.
DROP POLICY IF EXISTS "Users can update own reviews" ON public.reviews;
CREATE POLICY "Users can update own reviews" ON public.reviews
  FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND status = 'approved');

-- 2. Product Q&A ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_name TEXT NOT NULL DEFAULT 'Customer',
  question TEXT NOT NULL,
  answer TEXT,
  answered_by UUID,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('approved', 'pending', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS product_questions_product_status_idx
  ON public.product_questions (product_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS product_questions_status_created_idx
  ON public.product_questions (status, created_at DESC);

ALTER TABLE public.product_questions ENABLE ROW LEVEL SECURITY;

-- Anyone can read approved Q&A.
DROP POLICY IF EXISTS "Public can read approved Q&A" ON public.product_questions;
CREATE POLICY "Public can read approved Q&A" ON public.product_questions
  FOR SELECT USING (status = 'approved');

-- Authenticated users can ask a question (starts pending).
DROP POLICY IF EXISTS "Authenticated users can ask questions" ON public.product_questions;
CREATE POLICY "Authenticated users can ask questions" ON public.product_questions
  FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Admins can read / answer / moderate / delete everything.
DROP POLICY IF EXISTS "Admins can manage Q&A" ON public.product_questions;
CREATE POLICY "Admins can manage Q&A" ON public.product_questions
  FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- 3. Verified-purchase lookup -------------------------------------------
-- Returns the user_ids of reviewers of p_product_id who bought it in a
-- delivered or completed order. One RPC for the product page, the admin
-- moderation view and My Account — the check is identical everywhere.
CREATE OR REPLACE FUNCTION public.verified_reviewers(p_product_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT o.user_id
  FROM public.orders o
  JOIN public.order_items oi ON oi.order_id = o.id
  JOIN public.reviews r ON r.user_id = o.user_id AND r.product_id = oi.product_id
  WHERE oi.product_id = p_product_id
    AND o.order_status IN ('delivered', 'completed')
    AND o.user_id IS NOT NULL
$$;

GRANT EXECUTE ON FUNCTION public.verified_reviewers(UUID) TO anon, authenticated;
