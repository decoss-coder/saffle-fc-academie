-- L2 — Présence constatée par le coach, distincte de la réponse annoncée par la famille.
-- Retour arrière : 20261212120000_attendance_observed.ROLLBACK.md
-- Additif : la colonne `response` n'est pas modifiée.

alter table public.convocation_entries
  add column if not exists attendance_status text
    check (attendance_status in ('present', 'absent', 'late', 'excused')),
  add column if not exists attendance_recorded_by uuid references public.profiles(id) on delete set null,
  add column if not exists attendance_recorded_at timestamptz;

create index if not exists convocation_entries_attendance_idx
  on public.convocation_entries (player_id, attendance_status);

-- Historique des corrections (qui, quand, ancienne et nouvelle valeur).
create table if not exists public.attendance_history (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.convocation_entries(id) on delete cascade,
  old_status text,
  new_status text,
  changed_by uuid references public.profiles(id) on delete set null,
  changed_at timestamptz not null default now()
);

create index if not exists attendance_history_entry_idx on public.attendance_history (entry_id);
alter table public.attendance_history enable row level security;

drop policy if exists "Staff read attendance history" on public.attendance_history;
create policy "Staff read attendance history"
  on public.attendance_history for select
  using (public.get_my_role() in ('admin', 'president', 'coach'));

create or replace function public.log_attendance_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.attendance_status is distinct from old.attendance_status then
    insert into public.attendance_history (entry_id, old_status, new_status, changed_by)
    values (new.id, old.attendance_status, new.attendance_status, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists convocation_entries_attendance_log on public.convocation_entries;
create trigger convocation_entries_attendance_log
  after update of attendance_status on public.convocation_entries
  for each row execute function public.log_attendance_change();

-- Rétro-remplissage prudent : seules les présences saisies par le personnel sont reprises.
update public.convocation_entries ce
set attendance_status = case ce.response
      when 'confirmed' then 'present'
      when 'absent' then 'absent'
      when 'late' then 'late'
      when 'declined' then 'excused'
    end,
    attendance_recorded_by = ce.responded_by,
    attendance_recorded_at = ce.responded_at
from public.profiles p
where p.id = ce.responded_by
  and p.role in ('admin', 'president', 'coach')
  and ce.response in ('confirmed', 'absent', 'late', 'declined')
  and ce.attendance_status is null;
