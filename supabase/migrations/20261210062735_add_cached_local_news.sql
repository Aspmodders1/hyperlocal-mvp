-- Cached public news articles for Karmic's Local News feed.
create table if not exists public.local_news (
  id uuid primary key default gen_random_uuid(),
  article_url text not null unique,
  title text not null,
  summary text,
  source_name text not null default 'News source',
  published_at timestamptz,
  region text not null default 'Bihar',
  provider text not null default 'google_news_rss',
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists local_news_published_at_idx
  on public.local_news (published_at desc nulls last);
create index if not exists local_news_region_published_idx
  on public.local_news (region, published_at desc nulls last);

alter table public.local_news enable row level security;
drop policy if exists "Public can read cached local news" on public.local_news;
create policy "Public can read cached local news"
  on public.local_news for select
  to anon, authenticated
  using (true);
grant select on public.local_news to anon, authenticated;

create table if not exists public.local_news_sync_state (
  id text primary key check (id = 'global'),
  last_synced_at timestamptz,
  refresh_started_at timestamptz
);
insert into public.local_news_sync_state (id)
values ('global')
on conflict (id) do nothing;
alter table public.local_news_sync_state enable row level security;
