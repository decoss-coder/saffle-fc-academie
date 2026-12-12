# Retour arrière — 20261212100000_coach_team_assignments

À exécuter **après** le retour arrière de `20261212110000_coach_scoped_player_rls` (sinon les RLS référencent la table).

```sql
drop table if exists public.coach_team_assignments;
```
