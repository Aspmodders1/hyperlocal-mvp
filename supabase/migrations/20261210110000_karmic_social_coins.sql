-- Karmic social engagement and secure monthly coin wallet.
-- This migration is additive: existing favor/request/chat/rating tables are untouched.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table if not exists public.local_post_likes (
  post_id uuid not null references public.local_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists local_post_likes_user_idx on public.local_post_likes(user_id);

create table if not exists public.local_post_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.local_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists local_post_shares_post_idx on public.local_post_shares(post_id, created_at desc);

create table if not exists public.karmic_coin_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  monthly_free_remaining integer not null default 0 check (monthly_free_remaining >= 0),
  monthly_period date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.karmic_coin_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  delta integer not null check (delta <> 0),
  transaction_type text not null check (transaction_type in ('monthly_grant','coin_tip_sent','coin_tip_received','purchase')),
  reference_id uuid,
  period_start date,
  description text,
  created_at timestamptz not null default now()
);
create index if not exists karmic_coin_ledger_user_created_idx on public.karmic_coin_ledger(user_id, created_at desc);
create unique index if not exists karmic_coin_monthly_grant_once_idx
  on public.karmic_coin_ledger(user_id, period_start)
  where transaction_type = 'monthly_grant';

create table if not exists public.karmic_coin_transfers (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.local_posts(id) on delete cascade,
  amount integer not null check (amount between 1 and 10000),
  created_at timestamptz not null default now(),
  constraint karmic_coin_transfer_not_self check (sender_id <> recipient_id)
);
create index if not exists karmic_coin_transfers_recipient_idx on public.karmic_coin_transfers(recipient_id, created_at desc);

alter table public.local_post_likes enable row level security;
alter table public.local_post_shares enable row level security;
alter table public.karmic_coin_wallets enable row level security;
alter table public.karmic_coin_ledger enable row level security;
alter table public.karmic_coin_transfers enable row level security;

drop policy if exists local_post_likes_read_authenticated on public.local_post_likes;
create policy local_post_likes_read_authenticated on public.local_post_likes
  for select to authenticated using (true);
drop policy if exists local_post_likes_insert_own on public.local_post_likes;
create policy local_post_likes_insert_own on public.local_post_likes
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists local_post_likes_delete_own on public.local_post_likes;
create policy local_post_likes_delete_own on public.local_post_likes
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists local_post_shares_read_authenticated on public.local_post_shares;
create policy local_post_shares_read_authenticated on public.local_post_shares
  for select to authenticated using (true);
drop policy if exists local_post_shares_insert_own on public.local_post_shares;
create policy local_post_shares_insert_own on public.local_post_shares
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists karmic_coin_wallets_read_own on public.karmic_coin_wallets;
create policy karmic_coin_wallets_read_own on public.karmic_coin_wallets
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists karmic_coin_ledger_read_own on public.karmic_coin_ledger;
create policy karmic_coin_ledger_read_own on public.karmic_coin_ledger
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists karmic_coin_transfers_read_participant on public.karmic_coin_transfers;
create policy karmic_coin_transfers_read_participant on public.karmic_coin_transfers
  for select to authenticated using (
    sender_id = (select auth.uid()) or recipient_id = (select auth.uid())
  );
drop policy if exists karmic_coin_transfers_insert_sender on public.karmic_coin_transfers;
create policy karmic_coin_transfers_insert_sender on public.karmic_coin_transfers
  for insert to authenticated with check (
    sender_id = (select auth.uid()) and sender_id <> recipient_id and amount between 1 and 10000
  );

grant select on public.local_post_likes, public.local_post_shares,
  public.karmic_coin_wallets, public.karmic_coin_ledger, public.karmic_coin_transfers
  to authenticated;
grant insert, delete on public.local_post_likes to authenticated;
grant insert on public.local_post_shares, public.karmic_coin_transfers to authenticated;

create or replace function private.grant_monthly_karmic_coins(target_user uuid)
returns table(balance integer, monthly_free_remaining integer, monthly_period date)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  current_month date := date_trunc('month', now() at time zone 'UTC')::date;
  existing_month date;
begin
  if target_user is null or target_user <> auth.uid() then
    raise exception 'Not authorized to claim monthly coins';
  end if;

  insert into public.karmic_coin_wallets(user_id)
  values (target_user)
  on conflict (user_id) do nothing;

  select w.monthly_period into existing_month
  from public.karmic_coin_wallets w
  where w.user_id = target_user
  for update;

  if existing_month is distinct from current_month then
    update public.karmic_coin_wallets
      set balance = balance + 1500,
          monthly_free_remaining = 1500,
          monthly_period = current_month,
          updated_at = now()
      where user_id = target_user;

    insert into public.karmic_coin_ledger(user_id, delta, transaction_type, period_start, description)
    values (target_user, 1500, 'monthly_grant', current_month, 'Monthly free Karmic Coins');
  end if;

  return query
    select w.balance, w.monthly_free_remaining, w.monthly_period
    from public.karmic_coin_wallets w
    where w.user_id = target_user;
end;
$$;

create or replace function public.ensure_monthly_karmic_coins()
returns table(balance integer, monthly_free_remaining integer, monthly_period date)
language sql
security invoker
set search_path = pg_catalog, public, private
as $$
  select * from private.grant_monthly_karmic_coins(auth.uid());
$$;

create or replace function private.process_karmic_coin_transfer()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  sender_balance integer;
  post_owner uuid;
begin
  if auth.uid() is null or new.sender_id <> auth.uid() then
    raise exception 'Not authorized to send Karmic Coins';
  end if;
  if new.sender_id = new.recipient_id then
    raise exception 'Cannot send coins to yourself';
  end if;

  select p.user_id into post_owner
  from public.local_posts p
  where p.id = new.post_id;
  if post_owner is null or post_owner <> new.recipient_id then
    raise exception 'Coin recipient must own the selected post';
  end if;

  insert into public.karmic_coin_wallets(user_id)
  values (new.sender_id), (new.recipient_id)
  on conflict (user_id) do nothing;

  select w.balance into sender_balance
  from public.karmic_coin_wallets w
  where w.user_id = new.sender_id
  for update;

  if sender_balance < new.amount then
    raise exception 'Insufficient Karmic Coin balance';
  end if;

  update public.karmic_coin_wallets
    set balance = balance - new.amount,
        monthly_free_remaining = greatest(0, monthly_free_remaining - new.amount),
        updated_at = now()
    where user_id = new.sender_id;

  update public.karmic_coin_wallets
    set balance = balance + new.amount,
        updated_at = now()
    where user_id = new.recipient_id;

  insert into public.karmic_coin_ledger(user_id, delta, transaction_type, reference_id, description)
  values
    (new.sender_id, -new.amount, 'coin_tip_sent', new.id, 'Karmic Coins sent'),
    (new.recipient_id, new.amount, 'coin_tip_received', new.id, 'Karmic Coins received');

  return new;
end;
$$;

drop trigger if exists karmic_coin_transfer_process on public.karmic_coin_transfers;
create trigger karmic_coin_transfer_process
  before insert on public.karmic_coin_transfers
  for each row execute function private.process_karmic_coin_transfer();

revoke all on function private.grant_monthly_karmic_coins(uuid) from public, anon;
grant execute on function private.grant_monthly_karmic_coins(uuid) to authenticated;
revoke all on function public.ensure_monthly_karmic_coins() from public, anon;
grant execute on function public.ensure_monthly_karmic_coins() to authenticated;
revoke all on function private.process_karmic_coin_transfer() from public, anon, authenticated;
