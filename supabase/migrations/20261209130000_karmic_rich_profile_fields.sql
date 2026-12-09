-- Rich editable Karmic member profile fields.
alter table public.users
  add column if not exists bio text,
  add column if not exists location_label text,
  add column if not exists skills text[] not null default '{}',
  add column if not exists interests text[] not null default '{}',
  add column if not exists badges text[] not null default '{}';

alter table public.users
  drop constraint if exists users_bio_length_check,
  drop constraint if exists users_location_label_length_check,
  drop constraint if exists users_profile_tags_count_check;

alter table public.users
  add constraint users_bio_length_check
    check (bio is null or char_length(bio) <= 160),
  add constraint users_location_label_length_check
    check (location_label is null or char_length(location_label) <= 60),
  add constraint users_profile_tags_count_check
    check (
      cardinality(skills) <= 10
      and cardinality(interests) <= 10
      and cardinality(badges) <= 10
    );
