-- Karmic: daily Rohtas local-news refresh at 07:00 Asia/Kolkata.
-- Required Vault names (configured separately): project_url, local_news_cron_jwt, newsdata_api_key.

create or replace function public.get_newsdata_api_key()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'newsdata_api_key'
  limit 1
$$;

revoke all on function public.get_newsdata_api_key() from public, anon, authenticated;
grant execute on function public.get_newsdata_api_key() to service_role;

do $$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'karmic-rohtas-news-7am-ist'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'karmic-rohtas-news-7am-ist',
    '30 1 * * *',
    $job$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/local-news-sync',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'local_news_cron_jwt'),
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'local_news_cron_jwt')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      ) as request_id;
    $job$
  );
end $$;
