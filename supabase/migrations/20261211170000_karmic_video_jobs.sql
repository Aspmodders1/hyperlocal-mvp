create table if not exists public.karmic_video_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 2000),
  duration_seconds integer not null check (duration_seconds in (15, 30, 60, 180, 300)),
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  worker_job_id text,
  result_url text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists karmic_video_jobs_user_created_idx
  on public.karmic_video_jobs (user_id, created_at desc);

alter table public.karmic_video_jobs enable row level security;

drop policy if exists "Users can read their own Karmic video jobs" on public.karmic_video_jobs;
create policy "Users can read their own Karmic video jobs"
  on public.karmic_video_jobs for select
  to authenticated using ((select auth.uid()) = user_id);

revoke all on public.karmic_video_jobs from anon, authenticated;
grant select on public.karmic_video_jobs to authenticated;
grant all on public.karmic_video_jobs to service_role;
