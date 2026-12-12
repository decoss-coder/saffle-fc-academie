-- Tests de cloisonnement (L1, L5, L7). À EXÉCUTER SUR UNE COPIE DE LA BASE, jamais en production.
-- Tout est annulé à la fin (rollback). Chaque test lève une exception s'il échoue.
-- Usage : psql "$COPIE_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/cloisonnement.sql
begin;

-- Données de test (UUID fixes, supprimées par le rollback)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'coach.u12@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'coach.sansequipe@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'parent.u12@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'parent.autre@test.local');
insert into public.profiles (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Coach U12', 'coach'),
  ('00000000-0000-0000-0000-0000000000a2', 'Coach sans équipe', 'coach'),
  ('00000000-0000-0000-0000-0000000000b1', 'Parent U12', 'parent'),
  ('00000000-0000-0000-0000-0000000000b2', 'Parent autre', 'parent')
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;
insert into public.players (id, matricule, first_name, last_name, birth_date, gender, category, team) values
  ('00000000-0000-0000-0000-0000000000c1', 'TEST-U12', 'Petit', 'Douze', '2014-01-01', 'M', 'u12', 'U12'),
  ('00000000-0000-0000-0000-0000000000c2', 'TEST-EQA', 'Grand', 'EquipeA', '2000-01-01', 'M', 'team_a', 'Équipe A');
insert into public.player_guardians (player_id, guardian_id) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1');
insert into public.coach_team_assignments (coach_user_id, team) values
  ('00000000-0000-0000-0000-0000000000a1', 'U12');

create or replace function pg_temp.as_user(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function pg_temp.count_players() returns integer language sql as
  $$ select count(*)::int from public.players where matricule like 'TEST-%' $$;

do $$
declare n integer;
begin
  -- Coach U12 : ne voit que le joueur U12
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
  n := pg_temp.count_players();
  if n <> 1 then raise exception 'ÉCHEC coach U12 : % joueur(s) visibles au lieu de 1', n; end if;
  if exists (select 1 from public.players where matricule = 'TEST-EQA') then
    raise exception 'ÉCHEC coach U12 voit un joueur de l''Équipe A'; end if;
  if public.can_access_player('00000000-0000-0000-0000-0000000000c2') then
    raise exception 'ÉCHEC can_access_player autorise le coach U12 sur un joueur de l''Équipe A'; end if;
  reset role;

  -- Coach sans équipe : ne voit aucun joueur
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  n := pg_temp.count_players();
  if n <> 0 then raise exception 'ÉCHEC coach sans équipe : % joueur(s) visibles', n; end if;
  reset role;

  -- Parent : ne voit que son enfant
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  n := pg_temp.count_players();
  if n <> 1 or exists (select 1 from public.players where matricule = 'TEST-EQA') then
    raise exception 'ÉCHEC parent U12 : % joueur(s) visibles', n; end if;
  reset role;

  -- Parent d'un autre enfant : aucun joueur de test
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
  n := pg_temp.count_players();
  if n <> 0 then raise exception 'ÉCHEC parent autre : % joueur(s) visibles', n; end if;
  reset role;

  raise notice 'OK : cloisonnement coach / parent';
end $$;

-- ───────── Messagerie, annonces, autorisations, réservations ─────────
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'admin@test.local') on conflict do nothing;
insert into public.profiles (id, full_name, role)
values ('00000000-0000-0000-0000-0000000000d1', 'Admin test', 'admin')
on conflict (id) do update set role = 'admin';

do $$
declare n integer; ok boolean;
begin
  -- Parent U12 peut ouvrir un fil avec le coach U12 (affecté), pas avec le coach sans équipe
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  insert into public.message_threads (player_id, guardian_id, coach_id)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1');
  begin
    insert into public.message_threads (player_id, guardian_id, coach_id)
      values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2');
    raise exception 'ÉCHEC : fil ouvert avec un coach non affecté';
  exception when insufficient_privilege then null; when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  reset role;

  -- Un parent d'un autre enfant ne voit pas ce fil ; le coach U12 le voit
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
  select count(*) into n from public.message_threads;
  if n <> 0 then raise exception 'ÉCHEC : parent tiers voit % fil(s)', n; end if;
  reset role;
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
  select count(*) into n from public.message_threads;
  if n <> 1 then raise exception 'ÉCHEC : coach U12 voit % fil(s) au lieu de 1', n; end if;
  reset role;

  -- Consentement : un parent tiers ne peut pas signer pour l'enfant d'un autre
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
  begin
    insert into public.player_consents (player_id, kind, granted, signed_by)
      values ('00000000-0000-0000-0000-0000000000c1', 'image_rights', true, '00000000-0000-0000-0000-0000000000b2');
    raise exception 'ÉCHEC : consentement signé par un tiers';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  reset role;

  -- Annonce d'équipe : visible du parent U12, invisible du parent tiers
  insert into public.announcements (title, body, audience, team, author_id)
    values ('Test U12', 'Corps', 'team', 'U12', '00000000-0000-0000-0000-0000000000d1');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  select count(*) into n from public.announcements where title = 'Test U12';
  if n <> 1 then raise exception 'ÉCHEC : parent U12 ne voit pas l''annonce de son équipe'; end if;
  reset role;
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
  select count(*) into n from public.announcements where title = 'Test U12';
  if n <> 0 then raise exception 'ÉCHEC : parent tiers voit l''annonce de l''équipe U12'; end if;
  reset role;

  -- Réservation : deux créneaux qui se chevauchent sont refusés
  insert into public.club_resources (id, name, kind) values ('00000000-0000-0000-0000-0000000000e1', 'Terrain test', 'field');
  insert into public.resource_bookings (resource_id, starts_at, ends_at, purpose)
    values ('00000000-0000-0000-0000-0000000000e1', '2030-01-01 10:00+00', '2030-01-01 12:00+00', 'A');
  begin
    insert into public.resource_bookings (resource_id, starts_at, ends_at, purpose)
      values ('00000000-0000-0000-0000-0000000000e1', '2030-01-01 11:00+00', '2030-01-01 13:00+00', 'B');
    raise exception 'ÉCHEC : chevauchement accepté';
  exception when exclusion_violation then null;
  end;
  -- Créneau contigu accepté
  insert into public.resource_bookings (resource_id, starts_at, ends_at, purpose)
    values ('00000000-0000-0000-0000-0000000000e1', '2030-01-01 12:00+00', '2030-01-01 14:00+00', 'C');

  -- Les primes ne fuient pas : un parent n'a pas accès à club_matches mais à la fonction de résultats
  insert into public.club_matches (team, title, opponent, match_date, score_home, score_away, bonus_amount)
    values ('U12', 'Match test', 'Adversaire', now() - interval '1 day', 2, 1, 50000);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  select count(*) into n from public.club_matches;
  if n <> 0 then raise exception 'ÉCHEC : parent lit club_matches (primes exposées)'; end if;
  select count(*) into n from public.family_match_results();
  if n <> 1 then raise exception 'ÉCHEC : résultat de l''équipe de l''enfant non visible (%).', n; end if;
  reset role;
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
  select count(*) into n from public.family_match_results();
  if n <> 0 then raise exception 'ÉCHEC : parent tiers voit des résultats'; end if;
  reset role;

  raise notice 'OK : messagerie, annonces, consentements, réservations, résultats';
end $$;

-- ───────── Historique de présence et rappels de cotisation ─────────
do $$
declare n integer; v_entry uuid; v_conv uuid;
begin
  insert into public.convocations (title, event_type, event_date, created_by)
    values ('Séance test', 'training', now() - interval '1 day', '00000000-0000-0000-0000-0000000000d1')
    returning id into v_conv;
  insert into public.convocation_entries (convocation_id, player_id)
    values (v_conv, '00000000-0000-0000-0000-0000000000c1') returning id into v_entry;

  -- Le coach U12 pointe : l'historique garde la trace ; la réponse annoncée n'est pas écrasée
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
  update public.convocation_entries set attendance_status = 'absent' where id = v_entry;
  update public.convocation_entries set attendance_status = 'late' where id = v_entry;
  reset role;
  select count(*) into n from public.attendance_history where entry_id = v_entry;
  if n <> 2 then raise exception 'ÉCHEC : % ligne(s) d''historique au lieu de 2', n; end if;
  if (select response from public.convocation_entries where id = v_entry) <> 'pending' then
    raise exception 'ÉCHEC : la réponse annoncée a été modifiée par le pointage'; end if;

  -- Le coach sans équipe ne peut pas pointer ce joueur
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
  update public.convocation_entries set attendance_status = 'present' where id = v_entry;
  reset role;
  if (select attendance_status from public.convocation_entries where id = v_entry) <> 'late' then
    raise exception 'ÉCHEC : un coach hors équipe a modifié la présence'; end if;

  -- Rappels : une échéance à J+3 génère un rappel push pour le parent, pas deux fois
  insert into public.player_dues (player_id, due_type, label, amount_due, due_date)
    values ('00000000-0000-0000-0000-0000000000c1', 'monthly', 'Cotisation test', 5000, current_date - 3);
  set local role service_role;
  perform public.queue_due_reminders();
  perform public.queue_due_reminders();
  reset role;
  select count(*) into n from public.notification_outbox where user_id = '00000000-0000-0000-0000-0000000000b1';
  if n <> 1 then raise exception 'ÉCHEC : % rappel(s) au lieu de 1 (dédoublonnage ou préférences)', n; end if;

  -- Le parent n'a pas le droit d'appeler la fonction de rappel
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  begin
    perform public.queue_due_reminders();
    raise exception 'ÉCHEC : un parent peut déclencher les rappels';
  exception when insufficient_privilege then null;
  end;
  reset role;

  raise notice 'OK : historique de présence et rappels';
end $$;

rollback;
