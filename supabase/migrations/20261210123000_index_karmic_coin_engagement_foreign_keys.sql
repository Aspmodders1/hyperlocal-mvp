-- Cover frequently joined foreign keys for social engagement and wallet transfers.
create index if not exists local_post_shares_user_idx
  on public.local_post_shares(user_id);
create index if not exists karmic_coin_transfers_sender_idx
  on public.karmic_coin_transfers(sender_id);
create index if not exists karmic_coin_transfers_post_idx
  on public.karmic_coin_transfers(post_id);