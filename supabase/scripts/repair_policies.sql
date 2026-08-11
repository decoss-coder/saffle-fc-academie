-- Script de réparation RLS (idempotent — sans erreur si déjà appliqué)
-- Aligné sur les migrations jusqu'à 20250709100000_align_can_access_player_club_viewers.sql
-- À exécuter dans Supabase SQL Editor si les politiques sont incohérentes ou obsolètes.
--
-- NE PAS utiliser pour remplacer `supabase db push` en routine : préférer les migrations versionnées.

-- ─── Helpers ───

create or replace function public.is_super_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles p
    left join public.phone_registry pr on pr.linked_user_id = p.id
    where p.id = auth.uid()
      and (
        coalesce(p.phone, pr.phone_normalized) = '+2250707189702'
        or lower(coalesce(p.full_name, pr.full_name, '')) = 'boty dia armel'
      )
  );
$$;

revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated;

create or replace function public.get_my_role()
returns public.user_role
language sql
security definer
set search_path = public
stable
as $$
  select case
    when public.is_super_admin() then 'admin'::public.user_role
    else (select role from public.profiles where id = auth.uid())
  end;
$$;

revoke all on function public.get_my_role() from public;
grant execute on function public.get_my_role() to authenticated;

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

revoke all on function public.is_club_operations_viewer() from public;
grant execute on function public.is_club_operations_viewer() to authenticated;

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

revoke all on function public.is_finance_viewer() from public;
grant execute on function public.is_finance_viewer() to authenticated;

create or replace function public.can_access_player(p_player_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.players pl
    where pl.id = p_player_id
      and pl.user_id = auth.uid()
  )
  or exists (
    select 1
    from public.player_guardians pg
    where pg.player_id = p_player_id
      and pg.guardian_id = auth.uid()
  )
  or public.is_club_operations_viewer();
$$;

revoke all on function public.can_access_player(uuid) from public;
grant execute on function public.can_access_player(uuid) to authenticated;

-- ─── Profiles ───

drop policy if exists "Admins can view all profiles" on public.profiles;
drop policy if exists "Staff can view all profiles" on public.profiles;
drop policy if exists "Club viewers can read profiles" on public.profiles;

create policy "Club viewers can read profiles"
  on public.profiles for select
  using (public.is_club_operations_viewer());

-- ─── Players ───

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
    or public.is_club_operations_viewer()
  );

create policy "Staff can insert players"
  on public.players for insert
  with check (public.get_my_role() in ('admin', 'president', 'coach'));

create policy "Staff can update players"
  on public.players for update
  using (public.get_my_role() in ('admin', 'president', 'coach'));

create policy "Staff can view all players"
  on public.players for select
  using (public.get_my_role() in ('admin', 'president', 'coach', 'treasurer'));

-- ─── Player guardians ───

drop policy if exists "Guardians can view own links" on public.player_guardians;
drop policy if exists "Staff can view player guardians" on public.player_guardians;
drop policy if exists "Club viewers can read player guardians" on public.player_guardians;

create policy "Guardians can view own links"
  on public.player_guardians for select
  to authenticated
  using (guardian_id = auth.uid());

create policy "Club viewers can read player guardians"
  on public.player_guardians for select
  to authenticated
  using (public.is_club_operations_viewer());

-- ─── Phone registry ───

drop policy if exists "Staff manage phone registry" on public.phone_registry;
drop policy if exists "Coaches can view parent phone registry" on public.phone_registry;
drop policy if exists "Staff can view phone registry for linking" on public.phone_registry;
drop policy if exists "Club viewers can read phone registry" on public.phone_registry;

create policy "Staff manage phone registry"
  on public.phone_registry for all
  using (public.get_my_role() in ('admin', 'president'))
  with check (public.get_my_role() in ('admin', 'president'));

create policy "Club viewers can read phone registry"
  on public.phone_registry for select
  using (public.is_club_operations_viewer());

-- ─── Cotisations & paiements joueurs ───

drop policy if exists "View player dues" on public.player_dues;
drop policy if exists "Treasurer manage player dues" on public.player_dues;
drop policy if exists "Treasurer update player dues" on public.player_dues;

create policy "View player dues"
  on public.player_dues for select
  using (
    exists (
      select 1 from public.players pl
      where pl.id = player_dues.player_id and pl.user_id = auth.uid()
    )
    or exists (
      select 1 from public.player_guardians pg
      where pg.player_id = player_dues.player_id and pg.guardian_id = auth.uid()
    )
    or public.get_my_role() in (
      'admin', 'treasurer', 'president', 'coach',
      'board', 'communication', 'logistics'
    )
  );

create policy "Treasurer manage player dues"
  on public.player_dues for insert
  with check (public.get_my_role() in ('admin', 'treasurer', 'president'));

create policy "Treasurer update player dues"
  on public.player_dues for update
  using (public.get_my_role() in ('admin', 'treasurer', 'president'));

drop policy if exists "View payments" on public.payments;
drop policy if exists "Create payments" on public.payments;
drop policy if exists "Treasurer update payments" on public.payments;

create policy "View payments"
  on public.payments for select
  using (
    exists (
      select 1 from public.players pl
      where pl.id = payments.player_id and pl.user_id = auth.uid()
    )
    or exists (
      select 1 from public.player_guardians pg
      where pg.player_id = payments.player_id and pg.guardian_id = auth.uid()
    )
    or public.get_my_role() in (
      'admin', 'treasurer', 'president',
      'board', 'communication', 'logistics'
    )
  );

create policy "Create payments"
  on public.payments for insert
  with check (
    public.get_my_role() in ('admin', 'treasurer', 'president')
    or (
      payer_user_id = auth.uid()
      and status = 'pending'
      and payment_method in ('wave', 'paydunya')
      and (
        exists (
          select 1 from public.player_guardians pg
          where pg.player_id = payments.player_id and pg.guardian_id = auth.uid()
        )
        or exists (
          select 1 from public.players pl
          where pl.id = payments.player_id and pl.user_id = auth.uid()
        )
      )
    )
  );

create policy "Treasurer update payments"
  on public.payments for update
  using (public.get_my_role() in ('admin', 'treasurer', 'president'));

-- ─── Comité directeur ───

drop policy if exists "Treasurer manage committee dues" on public.committee_dues;
drop policy if exists "Committee members view own dues" on public.committee_dues;

create policy "Treasurer manage committee dues"
  on public.committee_dues for all
  using (public.get_my_role() in ('admin', 'president', 'treasurer'))
  with check (public.get_my_role() in ('admin', 'president', 'treasurer'));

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

drop policy if exists "Treasurer manage committee payments" on public.committee_due_payments;
drop policy if exists "Committee members view own payments" on public.committee_due_payments;

create policy "Treasurer manage committee payments"
  on public.committee_due_payments for all
  using (public.get_my_role() in ('admin', 'president', 'treasurer'))
  with check (public.get_my_role() in ('admin', 'president', 'treasurer'));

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

-- ─── Convocations (lecture comité) ───

drop policy if exists "Club viewers read convocations" on public.convocations;
drop policy if exists "Club viewers read convocation entries" on public.convocation_entries;

create policy "Club viewers read convocations"
  on public.convocations for select
  using (public.is_club_operations_viewer());

create policy "Club viewers read convocation entries"
  on public.convocation_entries for select
  using (public.is_club_operations_viewer());
