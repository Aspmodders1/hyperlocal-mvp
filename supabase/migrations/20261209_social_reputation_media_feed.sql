-- Social Reputation & Status upgrade for Hyperlocal MVP
-- Global authenticated feed and requests; 10 km restriction remains on accept RPC.

alter table public.local_posts
  add column if not exists media_type text;

alter table public.local_posts
  drop constraint if exists local_posts_media_type_check;
alter table public.local_posts
  add constraint local_posts_media_type_check
  check (media_type is null or media_type in ('image','video'));

drop policy if exists favors_read_involved on public.favor_requests;
drop policy if exists favors_read_authenticated on public.favor_requests;
create policy favors_read_authenticated on public.favor_requests
for select to authenticated
using (true);

alter table public.favor_ratings
  add column if not exists body_language_rating smallint,
  add column if not exists style_rating smallint,
  add column if not exists reputation_rating smallint;

alter table public.favor_ratings
  drop constraint if exists favor_ratings_body_language_check,
  drop constraint if exists favor_ratings_style_check,
  drop constraint if exists favor_ratings_reputation_check;

alter table public.favor_ratings
  add constraint favor_ratings_body_language_check
    check (body_language_rating is null or body_language_rating between 1 and 5),
  add constraint favor_ratings_style_check
    check (style_rating is null or style_rating between 1 and 5),
  add constraint favor_ratings_reputation_check
    check (reputation_rating is null or reputation_rating between 1 and 5);

drop policy if exists favor_ratings_insert_after_completion on public.favor_ratings;
create policy favor_ratings_insert_creator_after_completion on public.favor_ratings
for insert to authenticated
with check (
  rater_id = (select auth.uid())
  and body_language_rating between 1 and 5
  and style_rating between 1 and 5
  and reputation_rating between 1 and 5
  and rating between 1 and 5
  and exists (
    select 1 from public.favor_requests fr
    where fr.id = favor_request_id
      and fr.status = 'completed'
      and fr.requester_id = (select auth.uid())
      and fr.accepted_by = rated_user_id
  )
);

create or replace function private.get_user_reputation(target_user_id uuid)
returns table (
  body_language_score numeric,
  style_score numeric,
  reputation_score numeric,
  overall_reputation_score numeric,
  rating_count bigint
)
language sql stable security definer set search_path = ''
as $$
  with scores as (
    select
      round(avg(r.body_language_rating)::numeric, 2) as body_score,
      round(avg(r.style_rating)::numeric, 2) as style_score,
      round(avg(r.reputation_rating)::numeric, 2) as trust_score,
      count(*) filter (
        where r.body_language_rating is not null
          and r.style_rating is not null
          and r.reputation_rating is not null
      )::bigint as total
    from public.favor_ratings r
    where r.rated_user_id = target_user_id
  )
  select
    coalesce(body_score, 0),
    coalesce(style_score, 0),
    coalesce(trust_score, 0),
    case when total = 0 then 0
      else round((coalesce(body_score,0) + coalesce(style_score,0) + coalesce(trust_score,0)) / 3, 2)
    end,
    total
  from scores
  where auth.uid() is not null;
$$;
revoke all on function private.get_user_reputation(uuid) from public, anon, authenticated;
grant execute on function private.get_user_reputation(uuid) to authenticated;

create or replace function public.get_user_reputation(target_user_id uuid)
returns table (
  body_language_score numeric,
  style_score numeric,
  reputation_score numeric,
  overall_reputation_score numeric,
  rating_count bigint
)
language sql stable set search_path = ''
as $$
  select * from private.get_user_reputation(target_user_id)
  where auth.uid() is not null;
$$;
revoke all on function public.get_user_reputation(uuid) from public, anon;
grant execute on function public.get_user_reputation(uuid) to authenticated;

create or replace function private.get_public_reputation(target_user_ids uuid[])
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  body_language_score numeric,
  style_score numeric,
  reputation_score numeric,
  overall_reputation_score numeric,
  rating_count bigint
)
language sql stable security definer set search_path = ''
as $$
  select
    u.id,
    coalesce(nullif(u.display_name, ''), 'Community member'),
    u.avatar_url,
    coalesce(r.body_language_score, 0),
    coalesce(r.style_score, 0),
    coalesce(r.reputation_score, 0),
    coalesce(r.overall_reputation_score, 0),
    coalesce(r.rating_count, 0)
  from public.users u
  left join lateral private.get_user_reputation(u.id) r on true
  where u.id = any(target_user_ids)
    and auth.uid() is not null;
$$;
revoke all on function private.get_public_reputation(uuid[]) from public, anon, authenticated;
grant execute on function private.get_public_reputation(uuid[]) to authenticated;

create or replace function public.get_public_reputation(target_user_ids uuid[])
returns table (
  user_id uuid,
  display_name text,
  avatar_url text,
  body_language_score numeric,
  style_score numeric,
  reputation_score numeric,
  overall_reputation_score numeric,
  rating_count bigint
)
language sql stable set search_path = ''
as $$
  select * from private.get_public_reputation(target_user_ids)
  where auth.uid() is not null;
$$;
revoke all on function public.get_public_reputation(uuid[]) from public, anon;
grant execute on function public.get_public_reputation(uuid[]) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-media',
  'community-media',
  true,
  20971520,
  array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists community_media_upload_own_folder on storage.objects;
create policy community_media_upload_own_folder on storage.objects
for insert to authenticated
with check (
  bucket_id = 'community-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create index if not exists local_posts_active_created_idx
  on public.local_posts(status, created_at desc);
create index if not exists favor_ratings_user_category_idx
  on public.favor_ratings(rated_user_id, created_at desc);
