# Karmic Video Studio

## Current cloud-video integration
- Karmic sends authenticated jobs to the Supabase Edge Function.
- The Edge Function calls Agnes AI's cloud video API; no GPU is needed on the phone or in Karmic.
- The initial integration creates one vertical 4, 8, or 12 second clip with `agnes-video-2.5-flash`.
- The provider returns a `video_id`; Karmic polls the provider server-side and stores the completed HTTPS result URL.
- Agnes API credentials stay in Supabase Edge Function secrets and are never sent to the mobile app.
- Free/default video generation is rate-limited (published reference: 1 executable request per minute). Provider promotions, access, quotas, and model availability can change.

## Required secret
Add `AGNES_API_KEY` under the Supabase project's Edge Function secrets. Do not paste the key into chat, app source, GitHub, or the mobile app. Until this secret exists, the function returns `VIDEO_PROVIDER_NOT_CONFIGURED` and makes no provider request.

## API contract used
- Create: `POST https://apihub.agnes-ai.com/v1/videos`
- Model: `agnes-video-2.5-flash`
- Poll: `GET https://apihub.agnes-ai.com/agnesapi?video_id=<VIDEO_ID>&model_name=agnes-video-2.5-flash`
- The provider API is asynchronous. Karmic throttles provider polling server-side so app status refreshes do not cause a tight provider polling loop.

## Optional legacy GPU worker
The previous `KARMIC_VIDEO_WORKER_URL` and `KARMIC_VIDEO_WORKER_TOKEN` adapter remains as a fallback if Agnes is not configured. It requires an HTTPS worker implementing:
- `POST /jobs` with `{ job_id, prompt, duration_seconds }`, returning `{ worker_job_id }`.
- `GET /jobs/{worker_job_id}`, returning `{ status, result_url?, error_message? }`.

## Not yet production complete
This integration generates one short clip, not a 15-second-to-5-minute finished video. Multi-scene script planning, multiple clip generation, voiceover, subtitle alignment, FFmpeg stitching, and final MP4 packaging are not implemented yet. Those require additional orchestration and a rendering service. The current change does not claim those features are live.

## Validation
- Validate the Expo JS bundle and Supabase function deployment.
- A real provider generation test requires an authorized Agnes API key with video-model access. Do not use a paid plan or billing upgrade without explicit approval.
