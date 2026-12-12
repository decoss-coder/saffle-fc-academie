-- L10 — Gestion des saisons par l'administration (une seule saison active).
-- Retour arrière : 20261212170000_admin_seasons.ROLLBACK.md

drop policy if exists "Admins manage seasons" on public.seasons;
create policy "Admins manage seasons" on public.seasons for all
  using (public.get_my_role() in ('admin', 'president'))
  with check (public.get_my_role() in ('admin', 'president'));

create or replace function public.activate_season(p_season_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.get_my_role() not in ('admin', 'president') then
    raise exception 'Accès refusé';
  end if;
  update public.seasons set is_active = false where is_active;
  update public.seasons set is_active = true where id = p_season_id;
end;
$$;
revoke all on function public.activate_season(uuid) from public;
grant execute on function public.activate_season(uuid) to authenticated;
