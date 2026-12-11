alter table public.karmic_video_jobs
  drop constraint if exists karmic_video_jobs_duration_seconds_check;

alter table public.karmic_video_jobs
  add constraint karmic_video_jobs_duration_seconds_check
  check (duration_seconds in (4, 8, 12));
