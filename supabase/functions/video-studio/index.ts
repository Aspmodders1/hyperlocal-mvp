import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Authentication required" }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Supabase server configuration missing" }, 503);

  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  let body: { action?: unknown; prompt?: unknown; duration_seconds?: unknown; job_id?: unknown };
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const action = typeof body.action === "string" ? body.action : "create";

  if (action === "status") {
    const jobId = typeof body.job_id === "string" ? body.job_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) return json({ error: "Invalid job ID" }, 400);
    const { data: job, error } = await admin.from("karmic_video_jobs")
      .select("id,status,duration_seconds,result_url,error_message,created_at,updated_at")
      .eq("id", jobId).eq("user_id", authData.user.id).maybeSingle();
    if (error) return json({ error: "Could not read video job" }, 500);
    if (!job) return json({ error: "Video job not found" }, 404);

    const workerUrl = Deno.env.get("KARMIC_VIDEO_WORKER_URL");
    const workerToken = Deno.env.get("KARMIC_VIDEO_WORKER_TOKEN");
    const { data: internal } = await admin.from("karmic_video_jobs")
      .select("worker_job_id").eq("id", jobId).eq("user_id", authData.user.id).maybeSingle();
    if (workerUrl && workerToken && internal?.worker_job_id && job.status !== "completed" && job.status !== "failed") {
      try {
        const base = new URL(workerUrl);
        if (base.protocol !== "https:") throw new Error("Worker URL must use HTTPS");
        const response = await fetch(new URL("/jobs/" + encodeURIComponent(internal.worker_job_id), base).toString(), {
          headers: { "Authorization": "Bearer " + workerToken },
          signal: AbortSignal.timeout(12000),
        });
        if (response.ok) {
          const worker = await response.json();
          const nextStatus = ["queued", "processing", "completed", "failed"].includes(worker.status) ? worker.status : job.status;
          const resultUrl = typeof worker.result_url === "string" && worker.result_url.startsWith("https://") ? worker.result_url : null;
          const errorMessage = typeof worker.error_message === "string" ? worker.error_message.slice(0, 500) : null;
          if (nextStatus !== job.status || resultUrl !== job.result_url || errorMessage !== job.error_message) {
            const { data: updated } = await admin.from("karmic_video_jobs")
              .update({ status: nextStatus, result_url: resultUrl, error_message: errorMessage, updated_at: new Date().toISOString() })
              .eq("id", jobId).eq("user_id", authData.user.id)
              .select("id,status,duration_seconds,result_url,error_message,created_at,updated_at").single();
            if (updated) return json({ job: updated });
          }
        }
      } catch (workerError) {
        console.warn("[video-studio] worker status check failed", workerError);
      }
    }
    return json({ job });
  }

  if (action !== "create") return json({ error: "Unsupported action" }, 400);
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const duration = Number(body.duration_seconds);
  if (!prompt || prompt.length > 2000) return json({ error: "Prompt must contain 1–2000 characters" }, 400);
  if (![15, 30, 60, 180, 300].includes(duration)) return json({ error: "Unsupported duration" }, 400);

  const workerUrl = Deno.env.get("KARMIC_VIDEO_WORKER_URL");
  const workerToken = Deno.env.get("KARMIC_VIDEO_WORKER_TOKEN");
  if (!workerUrl || !workerToken) {
    return json({ code: "WORKER_NOT_CONFIGURED", message: "No GPU worker is configured. No external API was called." }, 200);
  }
  let base: URL;
  try { base = new URL(workerUrl); } catch { return json({ error: "Invalid worker URL" }, 500); }
  if (base.protocol !== "https:") return json({ error: "Worker URL must use HTTPS" }, 500);

  const { data: inserted, error: insertError } = await admin.from("karmic_video_jobs")
    .insert({ user_id: authData.user.id, prompt, duration_seconds: duration, status: "queued" })
    .select("id,status,duration_seconds,created_at").single();
  if (insertError || !inserted) return json({ error: "Could not create video job" }, 500);

  try {
    const workerResponse = await fetch(new URL("/jobs", base).toString(), {
      method: "POST",
      headers: { "Authorization": "Bearer " + workerToken, "Content-Type": "application/json" },
      body: JSON.stringify({ job_id: inserted.id, prompt, duration_seconds: duration }),
      signal: AbortSignal.timeout(20000),
    });
    const workerBody = await workerResponse.json().catch(() => ({}));
    if (!workerResponse.ok || typeof workerBody.worker_job_id !== "string") {
      await admin.from("karmic_video_jobs").update({ status: "failed", error_message: "GPU worker rejected the job", updated_at: new Date().toISOString() }).eq("id", inserted.id);
      return json({ error: "GPU worker could not accept this job" }, 502);
    }
    await admin.from("karmic_video_jobs").update({ status: "processing", worker_job_id: workerBody.worker_job_id, updated_at: new Date().toISOString() }).eq("id", inserted.id);
    return json({ job: { ...inserted, status: "processing" } });
  } catch (error) {
    console.error("[video-studio] worker request failed", error);
    await admin.from("karmic_video_jobs").update({ status: "failed", error_message: "GPU worker connection failed", updated_at: new Date().toISOString() }).eq("id", inserted.id);
    return json({ error: "GPU worker connection failed" }, 502);
  }
});
