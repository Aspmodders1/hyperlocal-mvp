# Karmic Video Studio (preview)

The mobile app includes a Video Studio screen and calls the authenticated Supabase Edge Function named `video-studio`.

## Current behavior
- The UI accepts a prompt and target duration (15, 30, 60, 180, or 300 seconds).
- The Edge Function verifies the caller's Supabase access token.
- If no provider secrets are configured, it returns `PROVIDER_NOT_CONFIGURED` and makes no external request.
- Provider credentials are server-side only; never add them to the Expo app or repository.

## Enable a provider (requires owner approval of pricing)
1. Deploy `supabase/functions/video-studio/index.ts`.
2. Configure Supabase function secrets `FAL_KEY` and `FAL_VIDEO_ENDPOINT`.
3. Set `FAL_VIDEO_ENDPOINT` to a tested HTTPS endpoint on `fal.run` that accepts JSON `{ prompt, duration }`.
4. Confirm that endpoint's exact model input schema and pricing before enabling it.

This is an integration scaffold, not a completed video-generation service. It does not yet orchestrate multi-scene generation, polling, voiceover, subtitles, storage, or FFmpeg rendering. Do not describe it as a working automatic video generator until those stages are implemented and tested.
