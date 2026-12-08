-- Reseller programme phase 2: real applications + admin approval workflow.
--
-- Before this, /become-reseller inserted a registration with status
-- 'approved' and granted the reseller role instantly — no form, no review.
-- Now: applicants submit a full application (status 'pending'), an admin
-- reviews it in the admin panel, and review_reseller_application() performs
-- the status change + role grant/removal + applicant notification atomically.
-- Suspending/deactivating removes the reseller role, so the existing
-- role-based gate on /reseller blocks access immediately.

ALTER TABLE public.reseller_registrations
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS shop_name TEXT,
  ADD COLUMN IF NOT EXISTS facebook_page TEXT,
  ADD COLUMN IF NOT EXISTS experience TEXT,
  ADD COLUMN IF NOT EXISTS applicant_note TEXT,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

ALTER TABLE public.reseller_registrations
  DROP CONSTRAINT IF EXISTS reseller_registrations_status_check;
ALTER TABLE public.reseller_registrations
  ADD CONSTRAINT reseller_registrations_status_check
  CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'suspended', 'deactivated'));

-- Rejected applicants may delete their own rejected row to apply again
-- (there is deliberately no user UPDATE policy, so status cannot be
-- self-edited).
DROP POLICY IF EXISTS "Users can delete own rejected registration" ON public.reseller_registrations;
CREATE POLICY "Users can delete own rejected registration" ON public.reseller_registrations
  FOR DELETE USING (auth.uid() = user_id AND status = 'rejected');

CREATE OR REPLACE FUNCTION public.review_reseller_application(
  p_registration_id UUID,
  p_action TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg public.reseller_registrations%ROWTYPE;
  v_new_status TEXT;
  v_title TEXT;
  v_message TEXT;
  v_link TEXT;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  SELECT * INTO v_reg FROM public.reseller_registrations WHERE id = p_registration_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'application not found';
  END IF;

  IF p_action = 'review' THEN
    IF v_reg.status <> 'pending' THEN RAISE EXCEPTION 'only pending applications can move to review'; END IF;
    v_new_status := 'under_review';
  ELSIF p_action = 'approve' OR p_action = 'reactivate' THEN
    IF v_reg.status NOT IN ('pending', 'under_review', 'rejected', 'suspended', 'deactivated') THEN
      RAISE EXCEPTION 'cannot approve from status %', v_reg.status;
    END IF;
    v_new_status := 'approved';
  ELSIF p_action = 'reject' THEN
    IF COALESCE(btrim(p_reason), '') = '' THEN RAISE EXCEPTION 'a rejection reason is required'; END IF;
    IF v_reg.status NOT IN ('pending', 'under_review') THEN RAISE EXCEPTION 'only open applications can be rejected'; END IF;
    v_new_status := 'rejected';
  ELSIF p_action = 'suspend' THEN
    IF v_reg.status <> 'approved' THEN RAISE EXCEPTION 'only approved resellers can be suspended'; END IF;
    v_new_status := 'suspended';
  ELSIF p_action = 'deactivate' THEN
    IF v_reg.status NOT IN ('approved', 'suspended') THEN RAISE EXCEPTION 'only active resellers can be deactivated'; END IF;
    v_new_status := 'deactivated';
  ELSE
    RAISE EXCEPTION 'unknown action %', p_action;
  END IF;

  UPDATE public.reseller_registrations
  SET status = v_new_status,
      rejection_reason = CASE WHEN v_new_status = 'rejected' THEN p_reason
                              WHEN v_new_status = 'approved' THEN NULL
                              ELSE rejection_reason END,
      reviewed_by = CASE WHEN p_action = 'review' THEN reviewed_by ELSE auth.uid() END,
      reviewed_at = CASE WHEN p_action = 'review' THEN reviewed_at ELSE now() END,
      updated_at = now()
  WHERE id = p_registration_id;

  IF v_new_status = 'approved' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (v_reg.user_id, 'reseller')
    ON CONFLICT DO NOTHING;
    IF v_reg.shop_name IS NOT NULL AND btrim(v_reg.shop_name) <> '' THEN
      UPDATE public.profiles
      SET shop_name = v_reg.shop_name
      WHERE user_id = v_reg.user_id AND COALESCE(btrim(shop_name), '') = '';
    END IF;
    v_title := '🎉 রিসেলার আবেদন অনুমোদিত হয়েছে!';
    v_message := 'অভিনন্দন! আপনার রিসেলার আবেদন অনুমোদিত হয়েছে। এখন ড্যাশবোর্ডে গিয়ে প্রোডাক্ট শেয়ার করে আয় শুরু করুন।';
    v_link := '/reseller';
  ELSIF v_new_status = 'rejected' THEN
    DELETE FROM public.user_roles WHERE user_id = v_reg.user_id AND role = 'reseller';
    v_title := 'রিসেলার আবেদন গৃহীত হয়নি';
    v_message := 'দুঃখিত, আপনার রিসেলার আবেদনটি গৃহীত হয়নি। কারণ: ' || p_reason || ' — তথ্য ঠিক করে আবার আবেদন করতে পারবেন।';
    v_link := '/become-reseller';
  ELSIF v_new_status = 'suspended' THEN
    DELETE FROM public.user_roles WHERE user_id = v_reg.user_id AND role = 'reseller';
    v_title := 'আপনার রিসেলার অ্যাকাউন্ট সাময়িকভাবে স্থগিত';
    v_message := 'আপনার রিসেলার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।';
    v_link := '/become-reseller';
  ELSIF v_new_status = 'deactivated' THEN
    DELETE FROM public.user_roles WHERE user_id = v_reg.user_id AND role = 'reseller';
    v_title := 'আপনার রিসেলার অ্যাকাউন্ট বন্ধ করা হয়েছে';
    v_message := 'আপনার রিসেলার অ্যাকাউন্টটি বন্ধ করা হয়েছে। বিস্তারিত জানতে সাপোর্টে যোগাযোগ করুন।';
    v_link := '/become-reseller';
  ELSE
    RETURN v_new_status; -- 'review' needs no notification
  END IF;

  INSERT INTO public.notifications (user_id, title, message, type, link)
  VALUES (v_reg.user_id, v_title, v_message, 'reseller', v_link);

  RETURN v_new_status;
END;
$$;
