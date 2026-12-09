drop policy if exists reports_insert_own on public.user_reports;
create policy reports_insert_own on public.user_reports
for insert to authenticated
with check (
  reporter_id = (select auth.uid())
  and (
    (post_id is not null and exists (
      select 1 from public.local_posts p
      where p.id = post_id and p.user_id = reported_user_id
    ))
    or
    (request_id is not null and exists (
      select 1 from public.favor_requests fr
      where fr.id = request_id
        and reported_user_id in (fr.requester_id, fr.accepted_by)
    ))
  )
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'in_app_notifications'
     ) then
    alter publication supabase_realtime add table public.in_app_notifications;
  end if;
end;
$$;
