-- Karmic screenshot-parity profile fields, saved posts, and alert event types.
alter table public.users
  add column if not exists handle text,
  add column if not exists cover_url text;

create unique index if not exists users_handle_lower_uidx
  on public.users (lower(handle))
  where handle is not null and length(trim(handle)) > 0;

create table if not exists public.local_post_bookmarks (
  post_id uuid not null references public.local_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.local_post_bookmarks enable row level security;
revoke all on public.local_post_bookmarks from anon, public;
grant select, insert, delete on public.local_post_bookmarks to authenticated;

drop policy if exists "Users can read own bookmarks" on public.local_post_bookmarks;
create policy "Users can read own bookmarks" on public.local_post_bookmarks
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can add own bookmarks" on public.local_post_bookmarks;
create policy "Users can add own bookmarks" on public.local_post_bookmarks
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can remove own bookmarks" on public.local_post_bookmarks;
create policy "Users can remove own bookmarks" on public.local_post_bookmarks
  for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.in_app_notifications
  drop constraint if exists in_app_notifications_kind_check;
alter table public.in_app_notifications
  add constraint in_app_notifications_kind_check
  check (kind = any (array[
    'request_accepted','task_completed','new_rating',
    'post_like','coin_tip_received','monthly_coins_granted'
  ]::text[]));

create index if not exists local_post_bookmarks_user_created_idx
  on public.local_post_bookmarks(user_id, created_at desc);
