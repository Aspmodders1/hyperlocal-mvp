-- Fix ambiguous balance reference in the monthly wallet grant function.
create or replace function private.grant_monthly_karmic_coins(target_user uuid)
returns table(balance integer, monthly_free_remaining integer, monthly_period date)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  current_month date := date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
  existing_month date;
begin
  if target_user is null or target_user <> auth.uid() then
    raise exception 'Not authorized to claim monthly coins';
  end if;

  insert into public.karmic_coin_wallets(user_id)
  values (target_user)
  on conflict (user_id) do nothing;

  select w.monthly_period into existing_month
  from public.karmic_coin_wallets as w
  where w.user_id = target_user
  for update;

  if existing_month is distinct from current_month then
    update public.karmic_coin_wallets as w
      set balance = w.balance + 1500,
          monthly_free_remaining = 1500,
          monthly_period = current_month,
          updated_at = now()
      where w.user_id = target_user;

    insert into public.karmic_coin_ledger(user_id, delta, transaction_type, period_start, description)
    values (target_user, 1500, 'monthly_grant', current_month, 'Monthly free Karmic Coins');
  end if;

  return query
    select w.balance, w.monthly_free_remaining, w.monthly_period
    from public.karmic_coin_wallets as w
    where w.user_id = target_user;
end;
$$;
revoke all on function private.grant_monthly_karmic_coins(uuid) from public, anon;
grant execute on function private.grant_monthly_karmic_coins(uuid) to authenticated;
