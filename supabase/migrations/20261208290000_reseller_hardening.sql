-- Reseller programme phase 13 (FINAL): security hardening + performance.
--
-- This file collects every DB-side fix from the P13 audit of the
-- P2–P12 reseller programme. It is deliberately conservative: each
-- item either (a) enforces, server-side, a rule the programme already
-- documents and the live UI already follows, (b) tightens who may
-- call an RPC that already rejects anonymous callers internally, or
-- (c) adds a missing index. Nothing here changes a money definition,
-- a balance, or a live user flow.
--
-- WHAT IS *NOT* IN THIS FILE (flagged for the owner's decision in the
-- P13 audit report, because a safe fix needs a product/schema call,
-- not a drop-in patch):
--   * products.base_price is readable by anyone through the API
--     (products has a public SELECT policy and no column restriction;
--     the P4 "never expose base_price" rule is currently UI-only).
--     A column REVOKE is NOT safe to ship blind: the storefront uses
--     select('*') on products (src/hooks/useProducts.ts), and
--     PostgREST would fail those queries if a column vanished.
--     Proper fix = move buy price to an admin-only table (or switch
--     storefront reads to a view / explicit column lists), THEN
--     revoke. Owner decision required.
--   * Referral commissions (reseller_commissions) are created at
--     order INSERT on the client-supplied orders.total, are never
--     reversed when the order is cancelled, and are counted in full
--     in the withdrawal available-balance (P8 formula, mirrored in
--     src/lib/resellerBalances.ts) with no order-status filter.
--     Changing that definition changes live reseller balances, so it
--     is the owner's call (recommended: count only commissions whose
--     order is delivered/completed, or reverse on cancel like P7).
--   * Coupon used_count can be incremented by throwaway guest orders
--     carrying someone else's code (P9 counts at order insert).
--     Moving the count to delivery changes P9's documented design.
--   * site_settings is world-readable by design today (it holds the
--     public WhatsApp + manual-payment numbers the checkout shows).
--     No secret-like keys are seeded anywhere in the migrations —
--     but a secret must NEVER be stored in this table while the
--     public SELECT policy stands.

-- ---------------------------------------------------------------------
-- 1. HIGH FIX — order_items.reseller_profit is client-supplied and
--    was never validated server-side. The P4 floor trigger guards
--    reseller_prices, but nothing guarded P6 order lines: the P7
--    wallet trigger credits SUM(reseller_profit) when an admin marks
--    a reseller order delivered, so a tampered client could name its
--    own profit. This BEFORE INSERT trigger recomputes the profit for
--    every line of a reseller order using EXACTLY the P6 definition —
--    profit = max(0, line_total − floor × quantity), floor =
--    COALESCE(products.discount_price, products.price) — the same
--    formula the honest UI already sends (ResellerOrders.tsx), so
--    legitimate orders are byte-identical after this trigger; only
--    tampered values change. It never raises, so order placement can
--    never be blocked by it. SECURITY DEFINER is required: the order
--    lookup must succeed even when the inserting caller (e.g. the
--    permissive guest order-items policy) has no SELECT policy on
--    the parent order — with an invoker trigger that path would
--    silently skip the recompute.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_reseller_order_item_profit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reseller_id UUID;
  v_floor NUMERIC;
BEGIN
  -- A non-positive quantity can only be a tampered insert (the UI and
  -- the guest policy both require quantity > 0); it earns no profit.
  IF NEW.quantity IS NULL OR NEW.quantity <= 0 THEN
    NEW.reseller_profit := 0;
    RETURN NEW;
  END IF;

  SELECT reseller_id INTO v_reseller_id
  FROM public.orders WHERE id = NEW.order_id;

  -- Customer checkout orders (reseller_id NULL) keep the column's
  -- default behaviour untouched — Checkout never writes this column.
  IF v_reseller_id IS NULL OR NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(discount_price, price) INTO v_floor
  FROM public.products WHERE id = NEW.product_id;
  IF v_floor IS NULL THEN
    RETURN NEW; -- product gone: leave the value as sent, nothing to price against
  END IF;

  NEW.reseller_profit :=
    GREATEST(0, COALESCE(NEW.price, 0) - v_floor * NEW.quantity);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_reseller_order_item_profit ON public.order_items;
CREATE TRIGGER trg_enforce_reseller_order_item_profit
BEFORE INSERT ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.enforce_reseller_order_item_profit();

-- ---------------------------------------------------------------------
-- 2. MEDIUM FIX — reseller_registrations INSERT policy did not
--    restrict the status a user could self-assign: any signed-in
--    user could insert their own registration already marked
--    'approved' (and unlimited duplicate rows). No role is granted
--    by a row alone (every money RPC gates on has_role), so this is
--    defence-in-depth, not a live exploit — but the application flow
--    should be server-enforced. The live form inserts status
--    'pending' explicitly (src/pages/ResellerRegister.tsx), and the
--    admin "Admins can manage registrations" FOR ALL policy still
--    covers admin-side inserts, so this changes nothing legitimate.
--    (A UNIQUE(user_id) constraint is intentionally NOT added here:
--    it would fail to apply if the live table already holds duplicate
--    rows from the pre-P2 flow. Check for duplicates first, then add
--    it as its own step — see the audit report.)
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can create registration" ON public.reseller_registrations;
CREATE POLICY "Users can create registration" ON public.reseller_registrations
  FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- ---------------------------------------------------------------------
-- 3. LOW FIX — the reseller UPDATE policy on products checked only
--    the OLD row (USING) and had no WITH CHECK, so a reseller could
--    update their own product and reassign reseller_id (to NULL or
--    another user) in the same write. Recreate it with the identical
--    expression as WITH CHECK. The live UI always writes
--    reseller_id = the caller's own id (ResellerProducts.tsx
--    basePayload), so legitimate edits are unaffected.
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Resellers can update own products" ON public.products;
CREATE POLICY "Resellers can update own products" ON public.products
  FOR UPDATE TO authenticated
  USING (auth.uid() = reseller_id AND has_role(auth.uid(), 'reseller'::app_role))
  WITH CHECK (auth.uid() = reseller_id AND has_role(auth.uid(), 'reseller'::app_role));

-- ---------------------------------------------------------------------
-- 4. LOW FIX — legacy notify_reseller_commission() (migration
--    20260308112327) is SECURITY DEFINER without a pinned search_path.
--    Every object it touches is schema-qualified, so the practical
--    risk is minimal; pin it anyway. Guarded so a schema surprise can
--    never fail the whole hardening migration.
-- ---------------------------------------------------------------------
DO $$
BEGIN
  EXECUTE 'ALTER FUNCTION public.notify_reseller_commission() SET search_path = public';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'P13: notify_reseller_commission search_path pin skipped: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------
-- 5. Defence-in-depth — EXECUTE grants on the auth-gated RPCs.
--    Postgres grants EXECUTE to PUBLIC by default, so today these
--    functions are callable by anonymous clients; every one of them
--    already rejects unauthenticated callers internally (admin /
--    reseller role checks), so this changes no behaviour for any
--    legitimate user — it only removes anonymous probing surface.
--    All seven are called exclusively from authenticated admin /
--    reseller UI (verified in src/). validate_coupon is deliberately
--    NOT in this list: guest checkout calls it anonymously.
--    has_role / has_admin_access are NOT touched: RLS policies
--    evaluate them for every role, including anon.
--    Note: CREATE OR REPLACE in a future migration keeps these
--    grants; a brand-new function would get the defaults again.
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.review_reseller_application(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.review_reseller_application(UUID, TEXT, TEXT) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.request_withdrawal(NUMERIC, TEXT, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.request_withdrawal(NUMERIC, TEXT, TEXT) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.review_withdrawal(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.review_withdrawal(UUID, TEXT, TEXT, TEXT) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.admin_adjust_reseller_wallet(UUID, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.admin_adjust_reseller_wallet(UUID, NUMERIC, TEXT) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.create_reseller_coupon(TEXT, NUMERIC, INTEGER, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.create_reseller_coupon(TEXT, NUMERIC, INTEGER, TIMESTAMPTZ) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.set_reseller_coupon_active(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.set_reseller_coupon_active(UUID, BOOLEAN) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.get_my_reseller_coupons() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_my_reseller_coupons() TO authenticated, service_role;

-- ---------------------------------------------------------------------
-- 6. Performance — indexes for the programme's hot queries that had
--    none. (Already indexed and therefore absent here: wallet ledger
--    by (reseller_id, created_at) and by order reference, orders by
--    (reseller_id, created_at), reseller_prices / price_history /
--    customers by reseller, coupons by reseller, support_tickets by
--    user and by status, notifications by (user_id, created_at),
--    reseller_credits by reseller, stock_movements by product.)
--    Plain CREATE INDEX (not CONCURRENTLY) to stay transaction-safe
--    inside a migration; the tables are small at this shop's scale.
-- ---------------------------------------------------------------------

-- P8 available-balance SUM + dashboard/admin commission lists.
CREATE INDEX IF NOT EXISTS reseller_commissions_reseller_idx
  ON public.reseller_commissions (reseller_id, created_at DESC);

-- Balance sums (by status), P8 daily-limit check, withdrawal lists.
CREATE INDEX IF NOT EXISTS reseller_withdrawals_reseller_idx
  ON public.reseller_withdrawals (reseller_id, status, requested_at DESC);

-- "Users can view own orders" / account order history.
CREATE INDEX IF NOT EXISTS orders_user_idx
  ON public.orders (user_id, created_at DESC);

-- P12 lifetime-sales + referral reporting (most orders have no code).
CREATE INDEX IF NOT EXISTS orders_referral_code_idx
  ON public.orders (referral_code)
  WHERE referral_code IS NOT NULL AND referral_code <> '';

-- Every order-detail read and the P7 trigger's per-order profit SUM.
CREATE INDEX IF NOT EXISTS order_items_order_idx
  ON public.order_items (order_id);

-- RPC existence checks (request_withdrawal / coupon gate) + profile loads.
CREATE INDEX IF NOT EXISTS reseller_registrations_user_idx
  ON public.reseller_registrations (user_id);

-- Admin application review queue.
CREATE INDEX IF NOT EXISTS reseller_registrations_status_idx
  ON public.reseller_registrations (status, created_at DESC);
