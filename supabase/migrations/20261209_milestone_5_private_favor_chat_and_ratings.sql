-- Milestone 5: private 1-on-1 chat and post-completion ratings
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.favor_ratings (
  id uuid primary key default gen_random_uuid(),
  favor_request_id uuid not null references public.favor_requests(id) on delete cascade,
  rater_id uuid not null references public.users(id) on delete cascade,
  rated_user_id uuid not null references public.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review text check (review is null or char_length(review) <= 500),
  created_at timestamptz not null default now(),
  constraint favor_ratings_one_per_direction unique (favor_request_id, rater_id),
  constraint favor_ratings_not_self check (rater_id <> rated_user_id)
);
alter table public.favor_ratings enable row level security;

drop policy if exists messages_insert_sender on public.messages;
drop policy if exists messages_read_participants on public.messages;
drop policy if exists messages_mark_read_receiver on public.messages;

create policy messages_insert_broadcast_only on public.messages
for insert to authenticated
with check (
  sender_id = (select auth.uid()) and is_broadcast = true
  and receiver_id is null and favor_request_id is null
  and latitude is not null and longitude is not null
  and latitude between -90 and 90 and longitude between -180 and 180
);

create policy messages_insert_favor_chat on public.messages
for insert to authenticated
with check (
  sender_id = (select auth.uid()) and is_broadcast = false
  and receiver_id is not null and favor_request_id is not null
  and latitude is not null and longitude is not null
  and latitude between -90 and 90 and longitude between -180 and 180
  and exists (
    select 1 from public.favor_requests fr
    where fr.id = favor_request_id and fr.status in ('accepted','completed')
      and fr.accepted_by is not null
      and (
        (fr.requester_id = (select auth.uid()) and receiver_id = fr.accepted_by)
        or (fr.accepted_by = (select auth.uid()) and receiver_id = fr.requester_id)
      )
  )
);

create policy messages_read_broadcasts on public.messages
for select to authenticated
using (
  is_broadcast = true and (
    sender_id = (select auth.uid())
    or is_user_within_10km((select auth.uid()), latitude, longitude)
  )
);

create policy messages_read_favor_chat on public.messages
for select to authenticated
using (
  is_broadcast = false and favor_request_id is not null
  and exists (
    select 1 from public.favor_requests fr
    where fr.id = favor_request_id and fr.status in ('accepted','completed')
      and (fr.requester_id = (select auth.uid()) or fr.accepted_by = (select auth.uid()))
      and (
        (sender_id = fr.requester_id and receiver_id = fr.accepted_by)
        or (sender_id = fr.accepted_by and receiver_id = fr.requester_id)
      )
  )
);

create policy favor_ratings_read_participants on public.favor_ratings
for select to authenticated
using (
  rater_id = (select auth.uid()) or rated_user_id = (select auth.uid())
  or exists (
    select 1 from public.favor_requests fr
    where fr.id = favor_request_id
      and (fr.requester_id = (select auth.uid()) or fr.accepted_by = (select auth.uid()))
  )
);

create policy favor_ratings_insert_after_completion on public.favor_ratings
for insert to authenticated
with check (
  rater_id = (select auth.uid())
  and exists (
    select 1 from public.favor_requests fr
    where fr.id = favor_request_id and fr.status = 'completed'
      and (
        (fr.requester_id = (select auth.uid()) and fr.accepted_by = rated_user_id)
        or (fr.accepted_by = (select auth.uid()) and fr.requester_id = rated_user_id)
      )
  )
);

create or replace function private.get_user_rating(target_user_id uuid)
returns table (average_rating numeric, rating_count bigint)
language sql stable security definer set search_path = ''
as $$
  select coalesce(round(avg(r.rating)::numeric, 2), 0::numeric), count(*)::bigint
  from public.favor_ratings r
  where r.rated_user_id = target_user_id and auth.uid() is not null;
$$;
revoke all on function private.get_user_rating(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.get_user_rating(uuid) to authenticated;

create or replace function public.get_user_rating(target_user_id uuid)
returns table (average_rating numeric, rating_count bigint)
language sql stable set search_path = ''
as $$
  select * from private.get_user_rating(target_user_id)
  where auth.uid() is not null;
$$;
revoke all on function public.get_user_rating(uuid) from public, anon;
grant execute on function public.get_user_rating(uuid) to authenticated;

grant select, insert on public.favor_ratings to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- Restrict existing Milestone 4 SECURITY DEFINER RPCs to signed-in users.
revoke all on function public.accept_favor_request(uuid) from public, anon;
revoke all on function public.complete_favor_request(uuid) from public, anon;
revoke all on function public.is_user_within_10km(uuid, double precision, double precision) from public, anon;
grant execute on function public.accept_favor_request(uuid) to authenticated;
grant execute on function public.complete_favor_request(uuid) to authenticated;
grant execute on function public.is_user_within_10km(uuid, double precision, double precision) to authenticated;
