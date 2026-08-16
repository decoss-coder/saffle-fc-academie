-- Allow IPN (service_role) to fan-out the same in-app notifications as
-- a manual treasurer confirmation. The function is SECURITY DEFINER; this
-- only adds EXECUTE for service_role (authenticated grant unchanged).

grant execute on function public.create_player_notifications(
  uuid,
  public.notification_type,
  text,
  text,
  text,
  uuid
) to service_role;
