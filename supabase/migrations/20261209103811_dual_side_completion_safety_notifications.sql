alter table public.favor_requests
  add column if not exists requester_completed_at timestamptz,
  add column if not exists helper_completed_at timestamptz,
  add column if not exists completed_at timestamptz;

update public.favor_requests
set requester_completed_at = coalesce(requester_completed_at, updated_at, created_at),
    helper_completed_at = coalesce(helper_completed_at, updated_at, created_at),
    completed_at = coalesce(completed_at, updated_at, created_at)
where status = 'completed';

create or replace function public.complete_favor_request(request_id uuid)
returns public.favor_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.favor_requests;
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_request from public.favor_requests where id = request_id for update;
  if not found then raise exception 'Request not found'; end if;
  if v_user <> v_request.requester_id and v_user <> v_request.accepted_by then
    raise exception 'Only the requester or accepted helper can confirm completion';
  end if;
  if v_request.status not in ('accepted','completed') then
    raise exception 'Only accepted tasks can be completed';
  end if;
  if v_user = v_request.requester_id then
    update public.favor_requests
      set requester_completed_at = coalesce(requester_completed_at, now()),
          status = case when helper_completed_at is not null then 'completed' else 'accepted' end,
          completed_at = case when helper_completed_at is not null then coalesce(completed_at, now()) else null end,
          updated_at = now()
      where id = request_id returning * into v_request;
  else
    update public.favor_requests
      set helper_completed_at = coalesce(helper_completed_at, now()),
          status = case when requester_completed_at is not null then 'completed' else 'accepted' end,
          completed_at = case when requester_completed_at is not null then coalesce(completed_at, now()) else null end,
          updated_at = now()
      where id = request_id returning * into v_request;
  end if;
  return v_request;
end;
$$;
revoke all on function public.complete_favor_request(uuid) from public;
grant execute on function public.complete_favor_request(uuid) to authenticated;

drop policy if exists favor_ratings_insert_creator_after_completion on public.favor_ratings;
create policy favor_ratings_insert_participants_after_completion
on public.favor_ratings for insert to authenticated
with check (
  rater_id = (select auth.uid())
  and rated_user_id <> rater_id
  and body_language_rating between 1 and 5
  and style_rating between 1 and 5
  and reputation_rating between 1 and 5
  and rating between 1 and 5
  and exists (
    select 1 from public.favor_requests fr
    where fr.id = favor_request_id
      and fr.status = 'completed'
      and (
        (fr.requester_id = rater_id and fr.accepted_by = rated_user_id)
        or (fr.accepted_by = rater_id and fr.requester_id = rated_user_id)
      )
  )
);

create unique index if not exists favor_ratings_one_per_user_per_task
  on public.favor_ratings(favor_request_id, rater_id);

create table if not exists public.in_app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('request_accepted','task_completed','new_rating')),
  title text not null,
  body text,
  request_id uuid references public.favor_requests(id) on delete set null,
  actor_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists in_app_notifications_user_created_idx
  on public.in_app_notifications(user_id, created_at desc);
alter table public.in_app_notifications enable row level security;
drop policy if exists notifications_read_own on public.in_app_notifications;
create policy notifications_read_own on public.in_app_notifications
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists notifications_update_own on public.in_app_notifications;
create policy notifications_update_own on public.in_app_notifications
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, update on public.in_app_notifications to authenticated;

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users(id) on delete cascade,
  reported_user_id uuid not null references public.users(id) on delete cascade,
  post_id uuid references public.local_posts(id) on delete set null,
  request_id uuid references public.favor_requests(id) on delete set null,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(),
  constraint user_reports_one_target check (num_nonnulls(post_id, request_id) = 1),
  constraint user_reports_not_self check (reporter_id <> reported_user_id)
);
alter table public.user_reports enable row level security;
drop policy if exists reports_insert_own on public.user_reports;
create policy reports_insert_own on public.user_reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));
drop policy if exists reports_read_own on public.user_reports;
create policy reports_read_own on public.user_reports
  for select to authenticated using (reporter_id = (select auth.uid()));
grant insert, select on public.user_reports to authenticated;

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_user_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_user_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists blocks_read_own on public.user_blocks;
create policy blocks_read_own on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists blocks_insert_own on public.user_blocks;
create policy blocks_insert_own on public.user_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
drop policy if exists blocks_delete_own on public.user_blocks;
create policy blocks_delete_own on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));
grant select, insert, delete on public.user_blocks to authenticated;

create or replace function public.notify_favor_request_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status = 'open' and new.status = 'accepted' then
    insert into public.in_app_notifications(user_id,kind,title,body,request_id,actor_id)
    values (new.requester_id,'request_accepted','Request accepted','A helper accepted your request.',new.id,new.accepted_by);
  end if;
  if old.status <> 'completed' and new.status = 'completed' then
    insert into public.in_app_notifications(user_id,kind,title,body,request_id,actor_id)
    values
      (new.requester_id,'task_completed','Task completed','Both sides confirmed completion.',new.id,new.accepted_by),
      (new.accepted_by,'task_completed','Task completed','Both sides confirmed completion.',new.id,new.requester_id);
  end if;
  return new;
end;
$$;
drop trigger if exists favor_request_notifications on public.favor_requests;
create trigger favor_request_notifications
after update of status on public.favor_requests
for each row execute function public.notify_favor_request_changes();

create or replace function public.notify_new_favor_rating()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.in_app_notifications(user_id,kind,title,body,request_id,actor_id)
  values (new.rated_user_id,'new_rating','New rating received','A task participant rated your contribution.',new.favor_request_id,new.rater_id);
  return new;
end;
$$;
drop trigger if exists favor_rating_notification on public.favor_ratings;
create trigger favor_rating_notification
after insert on public.favor_ratings
for each row execute function public.notify_new_favor_rating();

revoke all on function public.notify_favor_request_changes() from public;
revoke all on function public.notify_new_favor_rating() from public;
