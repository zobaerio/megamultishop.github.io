const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Simple in-memory rate limiter: 10 requests / 60s per IP
const buckets = new Map<string, { count: number; reset: number }>();
const LIMIT = 10;
const WINDOW_MS = 60_000;

function rateLimit(ip: string) {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || now > b.reset) {
    buckets.set(ip, { count: 1, reset: now + WINDOW_MS });
    return { ok: true, retryAfter: 0 };
  }
  if (b.count >= LIMIT) return { ok: false, retryAfter: Math.ceil((b.reset - now) / 1000) };
  b.count++;
  return { ok: true, retryAfter: 0 };
}

async function callAI(images: string[], mode: "single" | "combined", attempt = 0): Promise<Response> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const text =
    mode === "combined"
      ? `Analyze these ${images.length} images together. Identify the common product type or what they jointly suggest. Return short search keywords only.`
      : "What product is in this image? Give short search keywords.";

  const userContent: any[] = [
    { type: "text", text },
    ...images.map((url) => ({ type: "image_url", image_url: { url } })),
  ];

  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        {
          role: "system",
          content:
            "You identify products in images. Respond with ONLY 2-5 short search keywords (in English) describing the main product. No punctuation, no explanation. Example: 'red cotton shirt' or 'leather wallet'",
        },
        { role: "user", content: userContent },
      ],
    }),
  });

  if ((resp.status >= 500 || resp.status === 429) && attempt < 2) {
    const delay = 500 * Math.pow(2, attempt);
    await new Promise((r) => setTimeout(r, delay));
    return callAI(images, mode, attempt + 1);
  }
  return resp;
}

async function extractKeywords(images: string[], mode: "single" | "combined"): Promise<string> {
  const resp = await callAI(images, mode);
  if (!resp.ok) {
    const t = await resp.text();
    console.error("AI error", resp.status, t);
    throw new Response(JSON.stringify({ error: "AI failed", status: resp.status }), {
      status: resp.status === 429 ? 429 : resp.status === 402 ? 402 : 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    }) as any;
  }
  const data = await resp.json();
  return (data.choices?.[0]?.message?.content || "").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const rl = rateLimit(ip);
    if (!rl.ok) {
      return new Response(
        JSON.stringify({ error: `Too many requests. Try again in ${rl.retryAfter}s` }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": String(rl.retryAfter) } },
      );
    }

    const body = await req.json();
    const images: string[] = Array.isArray(body.images)
      ? body.images.filter((x: any) => typeof x === "string")
      : body.imageBase64
      ? [body.imageBase64]
      : [];

    if (images.length === 0) {
      return new Response(JSON.stringify({ error: "images required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (images.length > 4) {
      return new Response(JSON.stringify({ error: "Max 4 images per request" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    try {
      if (images.length === 1) {
        const kw = await extractKeywords(images, "single");
        return new Response(JSON.stringify({ keywords: kw, perImage: [kw], combined: kw }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Multi-image: per-image + combined in parallel
      const perPromises = images.map((img) => extractKeywords([img], "single"));
      const combinedPromise = extractKeywords(images, "combined");
      const [perImage, combined] = await Promise.all([Promise.all(perPromises), combinedPromise]);

      return new Response(
        JSON.stringify({ keywords: combined, combined, perImage }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    } catch (errResp) {
      if (errResp instanceof Response) return errResp;
      throw errResp;
    }
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
