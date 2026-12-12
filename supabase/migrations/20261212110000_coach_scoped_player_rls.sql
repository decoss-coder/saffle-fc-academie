-- L1 (2/2) — Un coach ne voit et ne modifie que les joueurs de ses équipes.
-- PRÉREQUIS : 20261212100000 appliquée (table + rétro-remplissage « toutes équipes »).
-- Retour arrière : 20261212110000_coach_scoped_player_rls.ROLLBACK.md
-- À RELIRE contre pg_policies de la base réelle avant application (migrations ≠ forcément état réel).

create or replace function public.player_team_label(p_team text, p_category public.player_category)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_team in ('U12', 'U16', 'Équipe A', 'Équipe B') then p_team
    when p_category = 'u12' then 'U12'
    when p_category = 'u16' then 'U16'
    when p_category = 'team_a' then 'Équipe A'
    when p_category = 'team_b' then 'Équipe B'
    else null
  end;
$$;

create or replace function public.coach_can_access_team(p_team text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.coach_team_assignments a
    where a.coach_user_id = auth.uid()
      and (a.team = '*' or (p_team is not null and a.team = p_team))
  );
$$;

revoke all on function public.coach_can_access_team(text) from public;
grant execute on function public.coach_can_access_team(text) to authenticated;

-- Lecture / écriture d'une ligne joueur par le personnel du club.
create or replace function public.staff_can_read_player_row(p_team text, p_category public.player_category)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select case
    when public.get_my_role() = 'coach'
      then public.coach_can_access_team(public.player_team_label(p_team, p_category))
    else public.is_club_operations_viewer()
  end;
$$;

revoke all on function public.staff_can_read_player_row(text, public.player_category) from public;
grant execute on function public.staff_can_read_player_row(text, public.player_category) to authenticated;

create or replace function public.staff_can_write_player_row(p_team text, p_category public.player_category)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select case
    when public.get_my_role() in ('admin', 'president') then true
    when public.get_my_role() = 'coach'
      then public.coach_can_access_team(public.player_team_label(p_team, p_category))
    else false
  end;
$$;

revoke all on function public.staff_can_write_player_row(text, public.player_category) from public;
grant execute on function public.staff_can_write_player_row(text, public.player_category) to authenticated;

-- Politiques players : on remplace les quatre politiques historiques.
drop policy if exists "Guardians can view linked players" on public.players;
drop policy if exists "Staff can view all players" on public.players;
drop policy if exists "Staff can insert players" on public.players;
drop policy if exists "Staff can update players" on public.players;

create policy "Guardians can view linked players"
  on public.players for select
  using (
    exists (
      select 1 from public.player_guardians pg
      where pg.player_id = players.id and pg.guardian_id = auth.uid()
    )
    or user_id = auth.uid()
  );

create policy "Staff can view players"
  on public.players for select
  using (public.staff_can_read_player_row(team, category));

create policy "Staff can insert players"
  on public.players for insert
  with check (public.staff_can_write_player_row(team, category));

create policy "Staff can update players"
  on public.players for update
  using (public.staff_can_write_player_row(team, category))
  with check (public.staff_can_write_player_row(team, category));

-- can_access_player : documents, photos, modules club passent par cette fonction.
create or replace function public.can_access_player(p_player_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.players pl
    where pl.id = p_player_id and pl.user_id = auth.uid()
  )
  or exists (
    select 1 from public.player_guardians pg
    where pg.player_id = p_player_id and pg.guardian_id = auth.uid()
  )
  or exists (
    select 1 from public.players pl
    where pl.id = p_player_id
      and public.staff_can_read_player_row(pl.team, pl.category)
  );
$$;

revoke all on function public.can_access_player(uuid) from public;
grant execute on function public.can_access_player(uuid) to authenticated;

-- Convocations : un coach ne gère les entrées (présences, réponses) que pour les joueurs de ses équipes.
drop policy if exists "Staff manage convocation entries" on public.convocation_entries;
create policy "Staff manage convocation entries"
  on public.convocation_entries for all
  using (
    exists (
      select 1 from public.players pl
      where pl.id = convocation_entries.player_id
        and public.staff_can_write_player_row(pl.team, pl.category)
    )
  )
  with check (
    exists (
      select 1 from public.players pl
      where pl.id = convocation_entries.player_id
        and public.staff_can_write_player_row(pl.team, pl.category)
    )
  );
