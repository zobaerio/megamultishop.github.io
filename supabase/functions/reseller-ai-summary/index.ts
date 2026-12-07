import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { stats, topProducts, recentSales } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const userPrompt = `নিচে একজন রিসেলারের পারফরম্যান্স ডেটা দেওয়া হলো (Mega Multi Shop, Bangladesh):

📊 মূল পরিসংখ্যান:
- মোট অর্ডার: ${stats.totalOrders}
- মোট পণ্য বিক্রি: ${stats.totalItemsSold}
- মোট বিক্রি (৳): ${stats.totalSalesAmount}
- মোট কমিশন আয় (৳): ${stats.totalCommission}
- বর্তমান ব্যালেন্স (৳): ${stats.availableBalance}

🏆 টপ প্রোডাক্ট (পরিমাণ, বিক্রি):
${topProducts.slice(0, 5).map((p: any, i: number) => `${i + 1}. ${p.product_name} — ${p.total_quantity} pcs, ৳${p.total_sales}`).join("\n") || "কোনো ডেটা নেই"}

🛒 সাম্প্রতিক বিক্রি (শেষ ১০):
${recentSales.slice(0, 10).map((s: any) => `- ${s.product_name} × ${s.quantity} = ৳${s.total}`).join("\n") || "কোনো ডেটা নেই"}

বাংলায় (Bengali) সংক্ষিপ্ত (৪-৬ লাইন), বন্ধুত্বপূর্ণ ও motivational সারাংশ দাও। যা থাকবে:
1. পারফরম্যান্সের highlight
2. কোন প্রোডাক্ট ভালো চলছে
3. ২-৩টি actionable পরামর্শ আয় বাড়ানোর জন্য
ইমোজি ব্যবহার করো, কিন্তু overdo করো না।`;

    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a friendly Bangladeshi reseller business coach. Always respond in Bengali (Bangla)." },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!r.ok) {
      if (r.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded, please try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (r.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add credits to your workspace." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await r.text();
      console.error("AI gateway error:", r.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await r.json();
    const summary = data.choices?.[0]?.message?.content || "সারাংশ তৈরি করা যায়নি।";

    return new Response(JSON.stringify({ summary }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("reseller-ai-summary error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
