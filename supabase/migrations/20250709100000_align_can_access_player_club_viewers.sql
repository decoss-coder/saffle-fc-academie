-- Aligne can_access_player() sur is_club_operations_viewer() (ADR-0013 / audit RLS 2026-07-09).
-- Débloque documents, photos et modules club en lecture pour le comité directeur.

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
