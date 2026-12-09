create or replace function public.notify_favor_request_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if old.status = 'open' and new.status = 'accepted' then
    insert into public.in_app_notifications(user_id,kind,title,body,request_id,actor_id)
    values (
      new.requester_id,
      'request_accepted',
      'Request accepted',
      'A helper within 10 km accepted your request. Open the task chat to coordinate.',
      new.id,
      new.accepted_by
    );
  end if;

  if old.status = 'accepted'
     and new.status = 'accepted'
     and (
       (old.requester_completed_at is null and new.requester_completed_at is not null)
       or
       (old.helper_completed_at is null and new.helper_completed_at is not null)
     ) then
    insert into public.in_app_notifications(user_id,kind,title,body,request_id,actor_id)
    values (
      case
        when old.requester_completed_at is null and new.requester_completed_at is not null then new.accepted_by
        else new.requester_id
      end,
      'task_completed',
      'Completion confirmation received',
      'Your task partner marked the task complete. Open the chat and confirm your side.',
      new.id,
      case
        when old.requester_completed_at is null and new.requester_completed_at is not null then new.requester_id
        else new.accepted_by
      end
    );
  end if;

  if old.status <> 'completed' and new.status = 'completed' then
    insert into public.in_app_notifications(user_id,kind,title,body,request_id,actor_id)
    values
      (new.requester_id,'task_completed','Task completed','Both sides confirmed completion. You can now rate your task partner.',new.id,new.accepted_by),
      (new.accepted_by,'task_completed','Task completed','Both sides confirmed completion. You can now rate your task partner.',new.id,new.requester_id);
  end if;

  return new;
end;
$function$;