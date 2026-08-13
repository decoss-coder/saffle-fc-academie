# Rollback — 20260813120000_notify_ipn_service_role.sql

```sql
revoke execute on function public.create_player_notifications(
  uuid,
  public.notification_type,
  text,
  text,
  text,
  uuid
) from service_role;
```

La grant `authenticated` d'origine est conservée (confirm manuelle inchangée).
