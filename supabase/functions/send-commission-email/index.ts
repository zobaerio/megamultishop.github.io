import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get unprocessed notifications
    const { data: notifications, error: fetchError } = await supabase
      .from("commission_notifications")
      .select("*")
      .eq("processed", false)
      .order("created_at", { ascending: true })
      .limit(10);

    if (fetchError) throw fetchError;

    if (!notifications || notifications.length === 0) {
      return new Response(JSON.stringify({ message: "No pending notifications" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results = [];

    for (const notification of notifications) {
      if (!notification.reseller_email) {
        // Mark as processed if no email
        await supabase
          .from("commission_notifications")
          .update({ processed: true })
          .eq("id", notification.id);
        continue;
      }

      // Send email using Supabase's built-in email (or log for now)
      // In production, integrate with Resend or another email service
      console.log(`📧 Commission Email to: ${notification.reseller_email}`);
      console.log(`   Name: ${notification.reseller_name}`);
      console.log(`   Amount: ৳${notification.commission_amount}`);
      console.log(`   Order ID: ${notification.order_id}`);

      // For now, we'll use the Supabase auth.admin to send a custom email
      // This is a placeholder - in production use Resend or similar
      
      // Mark as processed
      await supabase
        .from("commission_notifications")
        .update({ processed: true })
        .eq("id", notification.id);

      results.push({
        id: notification.id,
        email: notification.reseller_email,
        amount: notification.commission_amount,
        status: "processed",
      });
    }

    return new Response(JSON.stringify({ 
      success: true, 
      processed: results.length,
      results 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error) {
    console.error("Error processing commission notifications:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});