-- L1 (1/2) — Affectation des coachs aux équipes. Schéma + rétro-remplissage, SANS changer les droits.
-- Retour arrière : 20261212100000_coach_team_assignments.ROLLBACK.md
-- team = libellé d'équipe (U12, U16, Équipe A, Équipe B) ou '*' pour « toutes les équipes ».

create table if not exists public.coach_team_assignments (
  id uuid primary key default gen_random_uuid(),
  coach_user_id uuid not null references public.profiles(id) on delete cascade,
  team text not null check (btrim(team) <> ''),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (coach_user_id, team)
);

create index if not exists coach_team_assignments_coach_idx
  on public.coach_team_assignments (coach_user_id);

alter table public.coach_team_assignments enable row level security;

drop policy if exists "Coach reads own assignments" on public.coach_team_assignments;
create policy "Coach reads own assignments"
  on public.coach_team_assignments for select
  using (coach_user_id = auth.uid() or public.get_my_role() in ('admin', 'president'));

drop policy if exists "Admin manages assignments" on public.coach_team_assignments;
create policy "Admin manages assignments"
  on public.coach_team_assignments for all
  using (public.get_my_role() in ('admin', 'president'))
  with check (public.get_my_role() in ('admin', 'president'));

-- Rétro-remplissage : chaque coach existant garde « toutes les équipes » (aucun changement
-- de comportement tant que l'administrateur n'a pas restreint).
insert into public.coach_team_assignments (coach_user_id, team)
select p.id, '*'
from public.profiles p
where p.role = 'coach'
on conflict (coach_user_id, team) do nothing;
