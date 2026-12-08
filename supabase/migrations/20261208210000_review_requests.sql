-- Real review collection: when an order reaches delivered/completed, the
-- customer (if the order belongs to an account) gets one in-app
-- notification asking for a review, linking straight to the tracking page
-- whose items carry "review" buttons to each product's review form.
-- The insert is wrapped so a notification failure can NEVER block an
-- order status change.

CREATE OR REPLACE FUNCTION public.notify_review_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NOT NULL
     AND NEW.order_status IN ('delivered', 'completed')
     AND COALESCE(OLD.order_status, '') NOT IN ('delivered', 'completed') THEN
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        NEW.user_id,
        '🎉 আপনার অর্ডার ডেলিভারি হয়েছে!',
        'পণ্যগুলো কেমন লাগলো? আপনার অভিজ্ঞতা জানিয়ে একটা রিভিউ দিন — অন্য ক্রেতাদের সিদ্ধান্ত নিতে খুব সাহায্য হবে।',
        'order',
        '/track-order?tid=' || NEW.tracking_id
      );
    EXCEPTION WHEN OTHERS THEN
      -- Never let a notification problem block fulfilment.
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_review_request ON public.orders;
CREATE TRIGGER trg_notify_review_request
AFTER UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_review_request();
