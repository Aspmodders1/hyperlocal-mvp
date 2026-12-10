-- Consolidate equivalent permissive message policies into one OR policy per action.
-- This preserves the existing broadcast and accepted-favour chat access rules.
drop policy if exists messages_insert_broadcast_only on public.messages;
drop policy if exists messages_insert_favor_chat on public.messages;
drop policy if exists messages_read_broadcasts on public.messages;
drop policy if exists messages_read_favor_chat on public.messages;

create policy messages_insert_scoped on public.messages
for insert to authenticated
with check (
  (
    sender_id = (select auth.uid())
    and is_broadcast = true
    and receiver_id is null
    and favor_request_id is null
    and latitude is not null
    and longitude is not null
    and latitude between -90 and 90
    and longitude between -180 and 180
  )
  or
  (
    sender_id = (select auth.uid())
    and is_broadcast = false
    and receiver_id is not null
    and favor_request_id is not null
    and latitude is not null
    and longitude is not null
    and latitude between -90 and 90
    and longitude between -180 and 180
    and exists (
      select 1 from public.favor_requests fr
      where fr.id = messages.favor_request_id
        and fr.status in ('accepted','completed')
        and fr.accepted_by is not null
        and (
          (fr.requester_id = (select auth.uid()) and messages.receiver_id = fr.accepted_by)
          or
          (fr.accepted_by = (select auth.uid()) and messages.receiver_id = fr.requester_id)
        )
    )
  )
);

create policy messages_select_scoped on public.messages
for select to authenticated
using (
  (
    is_broadcast = true
    and (
      sender_id = (select auth.uid())
      or public.is_user_within_10km((select auth.uid()), latitude, longitude)
    )
  )
  or
  (
    is_broadcast = false
    and favor_request_id is not null
    and exists (
      select 1 from public.favor_requests fr
      where fr.id = messages.favor_request_id
        and fr.status in ('accepted','completed')
        and (fr.requester_id = (select auth.uid()) or fr.accepted_by = (select auth.uid()))
        and (
          (messages.sender_id = fr.requester_id and messages.receiver_id = fr.accepted_by)
          or
          (messages.sender_id = fr.accepted_by and messages.receiver_id = fr.requester_id)
        )
    )
  )
);
