# Retour arrière — 20261212120000_attendance_observed

```sql
drop trigger if exists convocation_entries_attendance_log on public.convocation_entries;
drop function if exists public.log_attendance_change();
drop table if exists public.attendance_history;
drop index if exists public.convocation_entries_attendance_idx;
alter table public.convocation_entries
  drop column if exists attendance_status,
  drop column if exists attendance_recorded_by,
  drop column if exists attendance_recorded_at;
```
Perte : les présences constatées saisies après la migration (la réponse annoncée `response` est intacte).
