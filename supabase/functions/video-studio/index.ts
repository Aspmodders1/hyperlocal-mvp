import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return Response.json({ error: "Backend auth is not configured" }, { status: 500, headers: corsHeaders });

  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !userData.user) return Response.json({ error: "Invalid session" }, { status: 401, headers: corsHeaders });

  let body: { prompt?: unknown; duration_seconds?: unknown };
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders }); }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const duration = Number(body.duration_seconds);
  if (!prompt || prompt.length > 2000) return Response.json({ error: "Prompt must contain 1–2000 characters" }, { status: 400, headers: corsHeaders });
  if (![15, 30, 60, 180, 300].includes(duration)) return Response.json({ error: "Unsupported duration" }, { status: 400, headers: corsHeaders });

  // Deliberately disabled until the owner configures a provider and approves its pricing.
  const providerKey = Deno.env.get("FAL_KEY");
  const providerEndpoint = Deno.env.get("FAL_VIDEO_ENDPOINT");
  if (!providerKey || !providerEndpoint) {
    return Response.json({ code: "PROVIDER_NOT_CONFIGURED", message: "No video provider configured; no external API was called." }, { status: 200, headers: corsHeaders });
  }

  let endpoint: URL;
  try { endpoint = new URL(providerEndpoint); } catch { return Response.json({ error: "Invalid provider endpoint" }, { status: 500, headers: corsHeaders }); }
  if (endpoint.protocol !== "https:" || !(endpoint.hostname === "fal.run" || endpoint.hostname.endsWith(".fal.run"))) {
    return Response.json({ error: "Provider endpoint must be an HTTPS fal.run endpoint" }, { status: 500, headers: corsHeaders });
  }

  try {
    const response = await fetch(endpoint.toString(), {
      method: "POST",
      headers: { "Authorization": "Key " + providerKey, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, duration }),
      signal: AbortSignal.timeout(20000),
    });
    const responseText = await response.text();
    let result: unknown;
    try { result = JSON.parse(responseText); } catch { result = { raw: responseText.slice(0, 2000) }; }
    return Response.json({ status: response.ok ? "submitted" : "provider_error", provider_status: response.status, result }, { status: response.ok ? 200 : 502, headers: corsHeaders });
  } catch (error) {
    console.error("[video-studio] provider request failed", error);
    return Response.json({ error: "Video provider request failed" }, { status: 502, headers: corsHeaders });
  }
});
