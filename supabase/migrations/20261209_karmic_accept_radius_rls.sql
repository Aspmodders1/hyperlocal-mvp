drop policy if exists favors_accept_within_10km on public.favor_requests;
create policy favors_accept_within_10km
on public.favor_requests
for update
to authenticated
using (
  status = 'open'
  and requester_id <> (select auth.uid())
  and public.is_user_within_10km((select auth.uid()), latitude, longitude)
)
with check (
  status = 'accepted'
  and requester_id <> (select auth.uid())
  and accepted_by = (select auth.uid())
  and public.is_user_within_10km((select auth.uid()), latitude, longitude)
);
revoke update on table public.favor_requests from authenticated;
grant update (status, accepted_by, updated_at) on table public.favor_requests to authenticated;
