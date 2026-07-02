-- Lecture comité directeur : membres bureau (board, communication, logistique, trésorier)
-- Aligné sur canViewClubOperations / canViewFinance côté app (ADR-0013).

create or replace function public.is_club_operations_viewer()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.get_my_role() in (
    'admin', 'president', 'coach', 'treasurer',
    'board', 'communication', 'logistics'
  );
$$;

create or replace function public.is_finance_viewer()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.get_my_role() in (
    'admin', 'president', 'treasurer',
    'board', 'communication', 'logistics'
  );
$$;

revoke all on function public.is_club_operations_viewer() from public;
grant execute on function public.is_club_operations_viewer() to authenticated;

revoke all on function public.is_finance_viewer() from public;
grant execute on function public.is_finance_viewer() to authenticated;

-- phone_registry : annuaire parents, membres comité, agents
drop policy if exists "Staff can view phone registry for linking" on public.phone_registry;
create policy "Club viewers can read phone registry"
  on public.phone_registry for select
  using (public.is_club_operations_viewer());

-- profiles : noms des parents liés via player_guardians
drop policy if exists "Staff can view all profiles" on public.profiles;
create policy "Club viewers can read profiles"
  on public.profiles for select
  using (public.is_club_operations_viewer());

-- joueurs
drop policy if exists "Guardians can view linked players" on public.players;
create policy "Guardians can view linked players"
  on public.players for select
  using (
    exists (
      select 1 from public.player_guardians pg
      where pg.player_id = players.id and pg.guardian_id = auth.uid()
    )
    or user_id = auth.uid()
    or public.is_club_operations_viewer()
  );

-- liens parent ↔ enfant
drop policy if exists "Staff can view player guardians" on public.player_guardians;
create policy "Club viewers can read player guardians"
  on public.player_guardians for select
  to authenticated
  using (public.is_club_operations_viewer());

-- cotisations comité directeur
drop policy if exists "Committee members view own dues" on public.committee_dues;
create policy "Committee members view own dues"
  on public.committee_dues for select
  using (
    exists (
      select 1 from public.phone_registry pr
      where pr.phone_normalized = committee_dues.member_phone
        and pr.linked_user_id = auth.uid()
    )
    or public.is_finance_viewer()
  );

-- paiements cotisations comité
drop policy if exists "Committee members view own payments" on public.committee_due_payments;
create policy "Committee members view own payments"
  on public.committee_due_payments for select
  using (
    exists (
      select 1
      from public.committee_dues cd
      join public.phone_registry pr on pr.phone_normalized = cd.member_phone
      where cd.id = committee_due_payments.committee_due_id
        and pr.linked_user_id = auth.uid()
    )
    or public.is_finance_viewer()
  );

-- convocations (stats annuaire parents)
drop policy if exists "Club viewers read convocations" on public.convocations;
create policy "Club viewers read convocations"
  on public.convocations for select
  using (public.is_club_operations_viewer());

drop policy if exists "Club viewers read convocation entries" on public.convocation_entries;
create policy "Club viewers read convocation entries"
  on public.convocation_entries for select
  using (public.is_club_operations_viewer());
