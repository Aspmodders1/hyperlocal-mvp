-- Community posts can be published without sharing GPS coordinates.
alter table public.local_posts
  alter column latitude drop not null,
  alter column longitude drop not null;

-- Allow authenticated members to read only public profile fields.
-- Email and precise coordinates remain inaccessible to other members.
revoke select on table public.users from anon, authenticated;
grant select (
  id, public_id, display_name, handle, avatar_url, cover_url, bio,
  location_label, skills, interests, badges
) on table public.users to authenticated;

drop policy if exists users_read_public_profile_directory on public.users;
create policy users_read_public_profile_directory
  on public.users for select to authenticated
  using (true);
