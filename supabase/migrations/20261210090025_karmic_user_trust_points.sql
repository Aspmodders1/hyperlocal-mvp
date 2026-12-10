-- Trust Point: one reversible trust endorsement per giver/receiver pair.
create table if not exists public.user_trust_points (
  giver_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (giver_id, receiver_id),
  constraint user_trust_points_no_self check (giver_id <> receiver_id)
);
create index if not exists user_trust_points_receiver_idx
  on public.user_trust_points(receiver_id, created_at desc);
alter table public.user_trust_points enable row level security;
drop policy if exists user_trust_points_read_authenticated on public.user_trust_points;
create policy user_trust_points_read_authenticated
  on public.user_trust_points for select to authenticated using (true);
drop policy if exists user_trust_points_insert_own on public.user_trust_points;
create policy user_trust_points_insert_own
  on public.user_trust_points for insert to authenticated
  with check (giver_id = (select auth.uid()) and receiver_id <> (select auth.uid()));
drop policy if exists user_trust_points_delete_own on public.user_trust_points;
create policy user_trust_points_delete_own
  on public.user_trust_points for delete to authenticated
  using (giver_id = (select auth.uid()));
grant select, insert, delete on public.user_trust_points to authenticated;
