-- Allow community posts without GPS; only favour requests require a precise location.
alter table public.local_posts
  alter column latitude drop not null,
  alter column longitude drop not null;

-- Public, authenticated-only profile lookup for feed cards and ASP ID search.
-- Returns safe profile fields only; never exposes email or precise coordinates.
create or replace function public.get_public_profiles(
  target_user_ids uuid[] default null,
  target_public_id text default null
)
returns table (
  id uuid,
  public_id text,
  display_name text,
  handle text,
  avatar_url text,
  cover_url text,
  bio text,
  location_label text,
  skills text[],
  interests text[],
  badges text[]
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return query
  select u.id, u.public_id, u.display_name, u.handle, u.avatar_url,
         u.cover_url, u.bio, u.location_label, u.skills, u.interests, u.badges
  from public.users u
  where
    (target_public_id is not null and upper(u.public_id) = upper(trim(target_public_id)))
    or
    (target_public_id is null and target_user_ids is not null and u.id = any(target_user_ids));
end;
$$;

revoke all on function public.get_public_profiles(uuid[], text) from public, anon;
grant execute on function public.get_public_profiles(uuid[], text) to authenticated;
