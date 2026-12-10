-- Karmic public member IDs, trust approval, and trust-gated direct chat.
create sequence if not exists public.karmic_public_id_seq start 1;

alter table public.users add column if not exists public_id text;
update public.users
set public_id = 'ASP' || lpad(nextval('public.karmic_public_id_seq')::text, 6, '0')
where public_id is null or public_id = '';
create unique index if not exists users_public_id_unique_idx on public.users(public_id);

create or replace function public.assign_karmic_public_id()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if new.public_id is null or new.public_id = '' then
    new.public_id := 'ASP' || lpad(nextval('public.karmic_public_id_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;
drop trigger if exists users_assign_karmic_public_id on public.users;
create trigger users_assign_karmic_public_id before insert on public.users
for each row execute function public.assign_karmic_public_id();

create table if not exists public.user_trust_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.users(id) on delete cascade,
  recipient_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint user_trust_requests_no_self check (sender_id <> recipient_id),
  constraint user_trust_requests_unique_pair unique(sender_id, recipient_id)
);
create index if not exists user_trust_requests_recipient_status_idx
  on public.user_trust_requests(recipient_id,status,created_at desc);
alter table public.user_trust_requests enable row level security;
drop policy if exists user_trust_requests_read_participant on public.user_trust_requests;
create policy user_trust_requests_read_participant on public.user_trust_requests
for select to authenticated using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));
drop policy if exists user_trust_requests_insert_sender on public.user_trust_requests;
create policy user_trust_requests_insert_sender on public.user_trust_requests
for insert to authenticated with check (user_direct_messages.sender_id = (select auth.uid()) and user_direct_messages.sender_id <> user_direct_messages.recipient_id);
drop policy if exists user_trust_requests_update_recipient on public.user_trust_requests;
create policy user_trust_requests_update_recipient on public.user_trust_requests
for update to authenticated using (recipient_id = (select auth.uid()) and status = 'pending')
with check (recipient_id = (select auth.uid()) and status in ('accepted','rejected'));
grant select,insert,update on public.user_trust_requests to authenticated;

create or replace function private.notify_karmic_trust_request()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.in_app_notifications(user_id,kind,title,body,actor_id)
    values(new.recipient_id,'trust_request','New Trust Request','A member wants to connect with you. Profile kholkar accept karein.',new.sender_id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    insert into public.user_trust_points(giver_id,receiver_id)
    values(new.recipient_id,new.sender_id) on conflict do nothing;
    insert into public.in_app_notifications(user_id,kind,title,body,actor_id)
    values(new.sender_id,'trust_request_accepted','Trust request accepted','Aapka Trust request accept ho gaya. Ab aap chat kar sakte hain.',new.recipient_id);
  end if;
  return new;
end;
$$;
revoke all on function private.notify_karmic_trust_request() from public,anon,authenticated;
drop trigger if exists karmic_trust_request_notify on public.user_trust_requests;
create trigger karmic_trust_request_notify after insert or update of status on public.user_trust_requests
for each row execute function private.notify_karmic_trust_request();

create table if not exists public.user_direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.users(id) on delete cascade,
  recipient_id uuid not null references public.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint user_direct_messages_no_self check(sender_id <> recipient_id)
);
create index if not exists user_direct_messages_pair_created_idx
on public.user_direct_messages(sender_id,recipient_id,created_at desc);
alter table public.user_direct_messages enable row level security;

drop policy if exists user_direct_messages_read_accepted on public.user_direct_messages;
create policy user_direct_messages_read_accepted on public.user_direct_messages
for select to authenticated using (
  (user_direct_messages.sender_id = (select auth.uid()) or user_direct_messages.recipient_id = (select auth.uid()))
  and exists (
    select 1 from public.user_trust_requests r
    where r.status = 'accepted'
      and ((r.sender_id = user_direct_messages.sender_id and r.recipient_id = user_direct_messages.recipient_id)
        or (r.sender_id = user_direct_messages.recipient_id and r.recipient_id = user_direct_messages.sender_id))
  )
);
drop policy if exists user_direct_messages_insert_accepted on public.user_direct_messages;
create policy user_direct_messages_insert_accepted on public.user_direct_messages
for insert to authenticated with check (
  sender_id = (select auth.uid()) and sender_id <> recipient_id
  and exists (
    select 1 from public.user_trust_requests r
    where r.status = 'accepted'
      and ((r.sender_id = sender_id and r.recipient_id = recipient_id)
        or (r.sender_id = recipient_id and r.recipient_id = sender_id))
  )
);
grant select,insert on public.user_direct_messages to authenticated;

create or replace function private.notify_karmic_direct_message()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $
begin
  insert into public.in_app_notifications(user_id,kind,title,body,actor_id)
  values(new.recipient_id,'direct_message','New Karmic message','Aapko ek naya private message mila hai.',new.sender_id);
  return new;
end;
$;
revoke all on function private.notify_karmic_direct_message() from public,anon,authenticated;
drop trigger if exists karmic_direct_message_notify on public.user_direct_messages;
create trigger karmic_direct_message_notify after insert on public.user_direct_messages
for each row execute function private.notify_karmic_direct_message();

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_trust_requests') then
    alter publication supabase_realtime add table public.user_trust_requests;
  end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_direct_messages') then
    alter publication supabase_realtime add table public.user_direct_messages;
  end if;
end $$;
