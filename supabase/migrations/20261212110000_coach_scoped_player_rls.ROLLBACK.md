# Retour arrière — 20261212110000_coach_scoped_player_rls

Restaure l'état précédent (accès global du coach). À exécuter **avant** le retour arrière de
`20261212100000`, et **après** ceux des migrations qui dépendent de ces fonctions
(`20261212140000` annonces, `20261212160000` matchs/ressources, `20261212190000` messagerie).

L'ordre compte : les politiques sont restaurées **avant** de supprimer les fonctions qu'elles utilisaient.

```sql
-- 1. Politiques convocations et joueurs
drop policy if exists "Staff manage convocation entries" on public.convocation_entries;
create policy "Staff manage convocation entries"
  on public.convocation_entries for all
  using (public.get_my_role() in ('admin', 'president', 'coach'))
  with check (public.get_my_role() in ('admin', 'president', 'coach'));

drop policy if exists "Staff can view players" on public.players;
drop policy if exists "Guardians can view linked players" on public.players;
drop policy if exists "Staff can insert players" on public.players;
drop policy if exists "Staff can update players" on public.players;

create policy "Guardians can view linked players"
  on public.players for select
  using (
    exists (select 1 from public.player_guardians pg
            where pg.player_id = players.id and pg.guardian_id = auth.uid())
    or user_id = auth.uid()
    or public.is_club_operations_viewer()
  );

create policy "Staff can view all players"
  on public.players for select
  using (public.get_my_role() in
    ('admin','president','coach','treasurer','board','communication','logistics'));

create policy "Staff can insert players"
  on public.players for insert
  with check (public.get_my_role() in ('admin','president','coach'));

create policy "Staff can update players"
  on public.players for update
  using (public.get_my_role() in ('admin','president','coach'));

-- 2. can_access_player d'origine
create or replace function public.can_access_player(p_player_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.players pl where pl.id = p_player_id and pl.user_id = auth.uid())
  or exists (select 1 from public.player_guardians pg where pg.player_id = p_player_id and pg.guardian_id = auth.uid())
  or public.is_club_operations_viewer();
$$;

-- 3. Fonctions ajoutées par cette migration
drop function if exists public.staff_can_write_player_row(text, public.player_category);
drop function if exists public.staff_can_read_player_row(text, public.player_category);
drop function if exists public.coach_can_access_team(text);
drop function if exists public.player_team_label(text, public.player_category);
```
