import { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { processMySubscriptionReminders } from "@/lib/enterprise";

/**
 * Step 16: once per session for a signed-in user, ask the database to
 * fire any due subscription reminder notifications. The RPC only
 * creates in-app notifications — it never creates an order and never
 * charges anything (the shop has no card on file; subscriptions here
 * are reminder preferences, and the UI says so wherever they appear).
 */
export default function SubscriptionReminderRunner() {
  const { user } = useAuth();
  const ranFor = useRef<string | null>(null);

  useEffect(() => {
    if (!user || ranFor.current === user.id) return;
    ranFor.current = user.id;
    void processMySubscriptionReminders();
  }, [user]);

  return null;
}
