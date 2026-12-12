import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const AGNES_BASE = "https://apihub.agnes-ai.com";
const AGNES_MODEL = "agnes-video-2.5-flash";
const FINAL_SELECT = "id,status,duration_seconds,result_url,error_message,created_at,updated_at";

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
      .select(FINAL_SELECT).eq("id", jobId).eq("user_id", authData.user.id).maybeSingle();
    if (error) return json({ error: "Could not read video job" }, 500);
    if (!job) return json({ error: "Video job not found" }, 404);

    const { data: internal } = await admin.from("karmic_video_jobs")
      .select("worker_job_id").eq("id", jobId).eq("user_id", authData.user.id).maybeSingle();

    if (internal?.worker_job_id?.startsWith("agnes:") && job.status !== "completed" && job.status !== "failed") {
      const lastPoll = Date.parse(job.updated_at);
      // The app checks status frequently; avoid repeatedly polling the provider.
      if (!Number.isFinite(lastPoll) || Date.now() - lastPoll >= 15000) {
        const agnesKey = Deno.env.get("AGNES_API_KEY");
        if (!agnesKey) return json({ job, code: "AGNES_API_KEY_NOT_CONFIGURED" });
        const videoId = internal.worker_job_id.slice("agnes:".length);
        try {
          const pollUrl = new URL("/agnesapi", AGNES_BASE);
          pollUrl.searchParams.set("video_id", videoId);
          pollUrl.searchParams.set("model_name", AGNES_MODEL);
          const response = await fetch(pollUrl, {
            headers: { "Authorization": "Bearer " + agnesKey },
            signal: AbortSignal.timeout(12000),
          });
          const now = new Date().toISOString();
          if (response.ok) {
            const provider = await response.json();
            const rawStatus = String(provider.status || "").toLowerCase();
            const candidateUrl = provider.url || provider.video_url || provider.data?.url;
            const resultUrl = typeof candidateUrl === "string" && candidateUrl.startsWith("https://") ? candidateUrl : null;
            const nextStatus = ["completed", "succeeded", "success", "done"].includes(rawStatus)
              ? (resultUrl ? "completed" : job.status)
              : ["failed", "error", "cancelled"].includes(rawStatus) ? "failed" : job.status;
            const rawError = provider.error_message || provider.message || provider.error;
            const errorMessage = nextStatus === "failed"
              ? (typeof rawError === "string" ? rawError.slice(0, 500) : "Agnes video generation failed")
              : null;
            const { data: updated } = await admin.from("karmic_video_jobs")
              .update({ status: nextStatus, result_url: resultUrl, error_message: errorMessage, updated_at: now })
              .eq("id", jobId).eq("user_id", authData.user.id).select(FINAL_SELECT).single();
            if (updated) return json({ job: updated });
          } else {
            await admin.from("karmic_video_jobs").update({ updated_at: now })
              .eq("id", jobId).eq("user_id", authData.user.id);
          }
        } catch (providerError) {
          console.warn("[video-studio] Agnes status check failed", providerError);
          await admin.from("karmic_video_jobs").update({ updated_at: new Date().toISOString() })
            .eq("id", jobId).eq("user_id", authData.user.id);
        }
      }
      return json({ job });
    }

    // Keep compatibility with the original optional GPU-worker contract.
    const workerUrl = Deno.env.get("KARMIC_VIDEO_WORKER_URL");
    const workerToken = Deno.env.get("KARMIC_VIDEO_WORKER_TOKEN");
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
              .eq("id", jobId).eq("user_id", authData.user.id).select(FINAL_SELECT).single();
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
  if (![4, 8, 12].includes(duration)) return json({ error: "Choose a clip length of 4, 8, or 12 seconds" }, 400);

  const agnesKey = Deno.env.get("AGNES_API_KEY");
  const workerUrl = Deno.env.get("KARMIC_VIDEO_WORKER_URL");
  const workerToken = Deno.env.get("KARMIC_VIDEO_WORKER_TOKEN");
  if (!agnesKey && (!workerUrl || !workerToken)) {
    return json({
      code: "VIDEO_PROVIDER_NOT_CONFIGURED",
      message: "Add AGNES_API_KEY as a Supabase Edge Function secret to enable cloud video generation. No external API was called.",
    }, 200);
  }

  const { data: inserted, error: insertError } = await admin.from("karmic_video_jobs")
    .insert({ user_id: authData.user.id, prompt, duration_seconds: duration, status: "queued" })
    .select("id,status,duration_seconds,created_at").single();
  if (insertError || !inserted) return json({ error: "Could not create video job" }, 500);

  if (agnesKey) {
    try {
      const response = await fetch(new URL("/v1/videos", AGNES_BASE), {
        method: "POST",
        headers: { "Authorization": "Bearer " + agnesKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: AGNES_MODEL,
          prompt,
          mode: "text",
          seconds: String(duration),
          size: "720P",
          aspect_ratio: "9:16",
          n: 1,
        }),
        signal: AbortSignal.timeout(30000),
      });
      const provider = await response.json().catch(() => ({}));
      const videoId = typeof provider.video_id === "string" ? provider.video_id : typeof provider.id === "string" ? provider.id : "";
      if (!response.ok || !videoId) {
        const providerCode = typeof provider.code === "string" ? provider.code.slice(0, 100) : "";
        const providerMessage = typeof provider.message === "string" ? provider.message.slice(0, 300) : "";
        const safeMessage = response.status === 429
          ? "Agnes rate limit reached. Wait before trying again."
          : response.status === 401 || response.status === 403
            ? "Agnes API key is invalid or does not have video access."
            : providerMessage || providerCode || "Agnes could not accept this video request.";
        const diagnostic = "Agnes HTTP " + response.status + (providerCode ? " [" + providerCode + "]" : "") + (providerMessage ? ": " + providerMessage : "");
        console.error("[video-studio] provider rejected create request", diagnostic);
        const { data: failedJob } = await admin.from("karmic_video_jobs")
          .update({ status: "failed", error_message: diagnostic.slice(0, 500), updated_at: new Date().toISOString() })
          .eq("id", inserted.id).eq("user_id", authData.user.id)
          .select(FINAL_SELECT).single();
        // Return a normal JSON response so mobile clients can display the provider's
        // actual queue/rate-limit message instead of a generic Edge Function non-2xx error.
        return json({
          job: failedJob || { ...inserted, status: "failed", error_message: diagnostic.slice(0, 500) },
          error: safeMessage,
          provider_status: response.status,
          provider_code: providerCode || null,
          code: response.status === 503 && providerCode === "video_queue_full" ? "PROVIDER_QUEUE_FULL"
            : response.status === 429 ? "PROVIDER_RATE_LIMITED" : "PROVIDER_REQUEST_FAILED",
        }, 200);
      }
      const { data: updated } = await admin.from("karmic_video_jobs")
        .update({ status: "processing", worker_job_id: "agnes:" + videoId, updated_at: new Date().toISOString() })
        .eq("id", inserted.id).eq("user_id", authData.user.id)
        .select(FINAL_SELECT).single();
      return json({ job: updated || { ...inserted, status: "processing" } });
    } catch (providerError) {
      console.error("[video-studio] Agnes create request failed", providerError);
      await admin.from("karmic_video_jobs").update({ status: "failed", error_message: "Could not connect to Agnes video API.", updated_at: new Date().toISOString() }).eq("id", inserted.id);
      return json({ error: "Could not connect to Agnes video API." }, 502);
    }
  }

  // Optional legacy GPU worker fallback.
  let base: URL;
  try { base = new URL(workerUrl!); } catch { return json({ error: "Invalid worker URL" }, 500); }
  if (base.protocol !== "https:") return json({ error: "Worker URL must use HTTPS" }, 500);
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
    const { data: updated } = await admin.from("karmic_video_jobs")
      .update({ status: "processing", worker_job_id: workerBody.worker_job_id, updated_at: new Date().toISOString() })
      .eq("id", inserted.id).eq("user_id", authData.user.id).select(FINAL_SELECT).single();
    return json({ job: updated || { ...inserted, status: "processing" } });
  } catch (error) {
    console.error("[video-studio] worker request failed", error);
    await admin.from("karmic_video_jobs").update({ status: "failed", error_message: "GPU worker connection failed", updated_at: new Date().toISOString() }).eq("id", inserted.id);
    return json({ error: "GPU worker connection failed" }, 502);
  }
});
