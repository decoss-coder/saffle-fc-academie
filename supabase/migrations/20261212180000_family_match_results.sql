-- L7-5 — Résultats de matchs visibles par les familles, SANS exposer les primes (bonus_amount).
-- Les parents/joueurs n'ont pas accès à club_matches ; cette fonction ne renvoie que les colonnes publiques,
-- pour les équipes de leurs enfants.
-- Retour arrière : 20261212180000_family_match_results.ROLLBACK.md

create or replace function public.family_match_results()
returns table (id uuid, team text, title text, opponent text, match_date timestamptz, score_home integer, score_away integer)
language sql
security definer
set search_path = public
stable
as $$
  select m.id, m.team, m.title, m.opponent, m.match_date, m.score_home, m.score_away
  from public.club_matches m
  where auth.uid() is not null
    and m.score_home is not null
    and exists (
      select 1 from public.players pl
      where public.player_team_label(pl.team, pl.category) = m.team
        and (pl.user_id = auth.uid()
             or exists (select 1 from public.player_guardians pg
                        where pg.player_id = pl.id and pg.guardian_id = auth.uid()))
    )
  order by m.match_date desc
  limit 30;
$$;

revoke all on function public.family_match_results() from public, anon;
grant execute on function public.family_match_results() to authenticated;
