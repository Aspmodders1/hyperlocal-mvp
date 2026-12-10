alter table public.local_news
  add column if not exists image_url text,
  add column if not exists content text;
