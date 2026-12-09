-- Hyperlocal MVP Milestone 4
-- Location-scoped favor requests and local broadcast messages.
-- Applied to Supabase project lcaeyihygysnmepghdud on 2026-12-09.

alter table public.favor_requests
  add column if not exists location_latitude double precision,
  add column if not exists location_longitude double precision;

update public.favor_requests
set location_latitude = latitude,
    location_longitude = longitude
where location_latitude is null or location_longitude is null;

alter table public.favor_requests
  alter column location_latitude set not null,
  alter column location_longitude set not null;

alter table public.favor_requests
  add constraint favor_requests_location_lat_check check (location_latitude between -90 and 90),
  add constraint favor_requests_location_lon_check check (location_longitude between -180 and 180);

alter table public.messages
  alter column receiver_id drop not null,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists is_broadcast boolean not null default false;

alter table public.messages
  add constraint messages_location_lat_check check (latitude is null or latitude between -90 and 90),
  add constraint messages_location_lon_check check (longitude is null or longitude between -180 and 180),
  add constraint messages_location_required check (latitude is not null and longitude is not null),
  add constraint messages_broadcast_receiver_check check (
    (is_broadcast = true and receiver_id is null) or
    (is_broadcast = false and receiver_id is not null)
  );

create or replace function public.is_user_within_10km(
  viewer_id uuid, target_lat double precision, target_lon double precision
) returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select viewer_id = auth.uid() and exists (
    select 1 from public.users u
    where u.id = auth.uid()
      and u.latitude is not null and u.longitude is not null
      and target_lat between -90 and 90 and target_lon between -180 and 180
      and 6371 * 2 * asin(sqrt(
        power(sin(radians(target_lat - u.latitude) / 2), 2) +
        cos(radians(u.latitude)) * cos(radians(target_lat)) *
        power(sin(radians(target_lon - u.longitude) / 2), 2)
      )) <= 10
  );
$$;

revoke all on function public.is_user_within_10km(uuid,double precision,double precision) from public;
grant execute on function public.is_user_within_10km(uuid,double precision,double precision) to authenticated;

drop policy if exists favors_read_involved on public.favor_requests;
create policy favors_read_involved on public.favor_requests
for select to authenticated
using (
  requester_id = (select auth.uid())
  or accepted_by = (select auth.uid())
  or (status = 'open' and public.is_user_within_10km((select auth.uid()), latitude, longitude))
);

drop policy if exists favors_update_requester on public.favor_requests;

drop policy if exists messages_read_participants on public.messages;
create policy messages_read_participants on public.messages
for select to authenticated
using (
  sender_id = (select auth.uid())
  or (
    (receiver_id = (select auth.uid()) or is_broadcast = true)
    and public.is_user_within_10km((select auth.uid()), latitude, longitude)
  )
);

drop policy if exists messages_insert_sender on public.messages;
create policy messages_insert_sender on public.messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and latitude is not null and longitude is not null
  and latitude between -90 and 90 and longitude between -180 and 180
  and (
    (is_broadcast = true and receiver_id is null)
    or (is_broadcast = false and receiver_id is not null and receiver_id <> (select auth.uid()))
  )
);

create or replace function public.accept_favor_request(request_id uuid)
returns public.favor_requests
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.favor_requests;
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_request from public.favor_requests where id = request_id for update;
  if not found then raise exception 'Request not found'; end if;
  if v_request.requester_id = v_user then raise exception 'You cannot accept your own request'; end if;
  if v_request.status <> 'open' then raise exception 'This request is no longer open'; end if;
  if not public.is_user_within_10km(v_user, v_request.latitude, v_request.longitude) then
    raise exception 'This request is outside your 10 km area';
  end if;
  update public.favor_requests
    set status = 'accepted', accepted_by = v_user, updated_at = now()
    where id = request_id returning * into v_request;
  return v_request;
end;
$$;

create or replace function public.complete_favor_request(request_id uuid)
returns public.favor_requests
language plpgsql security definer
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
    raise exception 'Only the requester or accepted helper can complete this request';
  end if;
  if v_request.status <> 'accepted' then raise exception 'Only accepted requests can be completed'; end if;
  update public.favor_requests
    set status = 'completed', updated_at = now()
    where id = request_id returning * into v_request;
  return v_request;
end;
$$;

revoke all on function public.accept_favor_request(uuid) from public;
revoke all on function public.complete_favor_request(uuid) from public;
grant execute on function public.accept_favor_request(uuid) to authenticated;
grant execute on function public.complete_favor_request(uuid) to authenticated;

create index if not exists favor_requests_status_location_idx
  on public.favor_requests(status, latitude, longitude);
create index if not exists messages_broadcast_location_idx
  on public.messages(is_broadcast, latitude, longitude, created_at desc);
