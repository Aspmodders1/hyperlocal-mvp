create or replace function private.notify_karmic_post_like()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare post_owner uuid;
begin
  if auth.uid() is not null and new.user_id <> auth.uid() then
    raise exception 'Invalid like actor';
  end if;
  select p.user_id into post_owner from public.local_posts p where p.id = new.post_id;
  if post_owner is not null and post_owner <> new.user_id then
    insert into public.in_app_notifications(user_id,kind,title,body,actor_id)
    values (post_owner,'post_like','Your post got a like','Someone liked your Karmic post.',new.user_id);
  end if;
  return new;
end;
$$;
revoke all on function private.notify_karmic_post_like() from public, anon, authenticated;
drop trigger if exists karmic_post_like_notification on public.local_post_likes;
create trigger karmic_post_like_notification after insert on public.local_post_likes
for each row execute function private.notify_karmic_post_like();

create or replace function private.notify_karmic_coin_transfer()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  insert into public.in_app_notifications(user_id,kind,title,body,actor_id)
  values (new.recipient_id,'coin_tip_received','You received Karmic Coins',new.amount::text || ' Karmic Coins were sent to you.',new.sender_id);
  return new;
end;
$$;
revoke all on function private.notify_karmic_coin_transfer() from public, anon, authenticated;
drop trigger if exists karmic_coin_transfer_notification on public.karmic_coin_transfers;
create trigger karmic_coin_transfer_notification after insert on public.karmic_coin_transfers
for each row execute function private.notify_karmic_coin_transfer();

create or replace function private.grant_monthly_karmic_coins(target_user uuid)
returns table(balance integer, monthly_free_remaining integer, monthly_period date)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare current_month date := date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
existing_month date;
begin
  if target_user is null or target_user <> auth.uid() then raise exception 'Not authorized to claim monthly coins'; end if;
  insert into public.karmic_coin_wallets(user_id) values (target_user) on conflict (user_id) do nothing;
  select w.monthly_period into existing_month from public.karmic_coin_wallets as w where w.user_id = target_user for update;
  if existing_month is distinct from current_month then
    update public.karmic_coin_wallets as w set balance = w.balance + 1500, monthly_free_remaining = 1500, monthly_period = current_month, updated_at = now() where w.user_id = target_user;
    insert into public.karmic_coin_ledger(user_id, delta, transaction_type, period_start, description) values (target_user, 1500, 'monthly_grant', current_month, 'Monthly free Karmic Coins');
    insert into public.in_app_notifications(user_id,kind,title,body) values (target_user,'monthly_coins_granted','1,500 Monthly Karmic Coins Ready','Your monthly free community coin allocation is active for tipping and favours.');
  end if;
  return query select w.balance, w.monthly_free_remaining, w.monthly_period from public.karmic_coin_wallets as w where w.user_id = target_user;
end;
$$;
revoke all on function private.grant_monthly_karmic_coins(uuid) from public, anon;
grant execute on function private.grant_monthly_karmic_coins(uuid) to authenticated;
