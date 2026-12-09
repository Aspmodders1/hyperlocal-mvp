-- Allow authenticated callers to execute the private, auth-checked reputation helpers.
grant execute on function private.get_user_reputation(uuid) to authenticated;
grant execute on function private.get_public_reputation(uuid[]) to authenticated;
