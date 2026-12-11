# Karmic Video Studio

## What is included
- Expo screen with prompt and target duration selection.
- Authenticated Supabase Edge Function.
- Per-user job table with row-level security.
- Server-side worker adapter. Provider credentials are never placed in the mobile app.
- Status lookup for a job owned by the signed-in user.

## Deploy
1. Apply `supabase/migrations/20261211170000_karmic_video_jobs.sql`.
2. Deploy `supabase/functions/video-studio/index.ts`.
3. Configure Edge Function secrets:
   - `KARMIC_VIDEO_WORKER_URL`: HTTPS base URL for a GPU worker.
   - `KARMIC_VIDEO_WORKER_TOKEN`: long random bearer token shared with that worker.
4. Worker contract:
   - `POST /jobs` with JSON `{ job_id, prompt, duration_seconds }`, bearer token; return `{ worker_job_id: string }`.
   - `GET /jobs/{worker_job_id}` with the same bearer token; return `{ status: queued|processing|completed|failed, result_url?: https URL, error_message?: string }`. Karmic polls this endpoint through Supabase. Do not give the worker the Supabase service-role key.
5. Until a real worker is deployed and configured, the function returns `WORKER_NOT_CONFIGURED` and makes no external call.

## Not yet production complete
This repository does not contain the GPU worker implementation, a free always-on GPU host, voice synthesis, subtitle alignment, scene generation, or FFmpeg rendering pipeline. This PR does not claim those are live. A GPU worker needs a host with the required GPU and model weights. Free notebook runtimes are temporary and cannot be treated as an always-on server.
