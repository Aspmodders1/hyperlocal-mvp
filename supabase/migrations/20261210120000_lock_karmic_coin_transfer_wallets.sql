-- Serialize both wallet rows in a stable order to avoid reciprocal-tip deadlocks.
create or replace function private.process_karmic_coin_transfer()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  sender_balance integer;
  post_owner uuid;
  lock_user uuid;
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
  values (new.sender_id)
  on conflict (user_id) do nothing;
  insert into public.karmic_coin_wallets(user_id)
  values (new.recipient_id)
  on conflict (user_id) do nothing;

  -- Lock both wallet rows in a stable order to avoid reciprocal-tip deadlocks.
  for lock_user in
    select w.user_id
    from public.karmic_coin_wallets w
    where w.user_id in (new.sender_id, new.recipient_id)
    order by w.user_id
    for update
  loop
    null;
  end loop;

  select w.balance into sender_balance
  from public.karmic_coin_wallets w
  where w.user_id = new.sender_id;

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
revoke all on function private.process_karmic_coin_transfer() from public, anon, authenticated;