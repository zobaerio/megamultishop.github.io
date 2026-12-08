import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { orderId, productName, quantity, price, total, orderDate } = await req.json();
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const provider = GEMINI_API_KEY
      ? { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", key: GEMINI_API_KEY, model: "gemini-3-flash-preview" }
      : LOVABLE_API_KEY
      ? { url: "https://ai.gateway.lovable.dev/v1/chat/completions", key: LOVABLE_API_KEY, model: provider!.model }
      : null;
    if (!provider) {
      const insight = `📦 এই অর্ডারে ${productName} × ${quantity} বিক্রি হয়েছে (মোট ৳${total}) — প্রোডাক্টটির চাহিদা আছে বলেই কাস্টমার অর্ডার করেছেন।\n💡 পরবর্তী পদক্ষেপ: ১) ডেলিভারির পর কাস্টমারকে ফলো-আপ মেসেজ দিয়ে রিভিউ চান। ২) এই প্রোডাক্টের অন্য কালার/সাইজ ও মিলিয়ে পরার আইটেম শেয়ার করে রিপিট অর্ডারের সুযোগ তৈরি করুন।`;
      return new Response(JSON.stringify({ insight }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const prompt = `একজন রিসেলারের একটি অর্ডারের তথ্য:
- অর্ডার ID: ${orderId}
- তারিখ: ${orderDate}
- পণ্য: ${productName}
- পরিমাণ: ${quantity}
- দাম: ৳${price}
- মোট: ৳${total}

বাংলায় ৩-৪ লাইনে দাও:
1) এই অর্ডারের সম্ভাব্য কারণ/বৈশিষ্ট্য (কেন এই প্রোডাক্ট, কেন এই পরিমাণ)
2) ২টি পরবর্তী পদক্ষেপ — কিভাবে এই কাস্টমারকে আবার engage করা যায় বা একই ধরনের অর্ডার বাড়ানো যায়
ইমোজি কম, সরাসরি ও actionable।`;

    const r = await fetch(provider!.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${provider!.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: provider!.model,
        messages: [
          { role: "system", content: "You are a Bangladeshi reseller sales coach. Reply only in Bengali, concise and actionable." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!r.ok) {
      if (r.status === 429)
        return new Response(JSON.stringify({ error: "Rate limit, please try again later." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      if (r.status === 402)
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      const t = await r.text();
      console.error("AI gateway error:", r.status, t);
      return new Response(JSON.stringify({ error: "AI gateway error" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await r.json();
    const insight = data.choices?.[0]?.message?.content || "ইনসাইট তৈরি করা যায়নি।";
    return new Response(JSON.stringify({ insight }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("order-ai-insight error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
