-- L5 — Messagerie parent ↔ coach de l'équipe de l'enfant. RÈGLE PAR DÉFAUT À VALIDER PAR LE CLUB :
--  * un fil relie un tuteur d'un joueur au coach affecté à l'équipe de ce joueur (jamais joueur ↔ adulte) ;
--  * administrateur et président peuvent lire et masquer les messages (modération) ;
--  * aucune pièce jointe.
-- Prérequis : 20261212100000 et 20261212110000.
-- Retour arrière : 20261212190000_messaging.ROLLBACK.md

create table if not exists public.message_threads (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  guardian_id uuid not null references public.profiles(id) on delete cascade,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (player_id, guardian_id, coach_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.message_threads(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (btrim(body) <> '' and length(body) <= 2000),
  is_hidden boolean not null default false,
  hidden_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists messages_thread_idx on public.messages (thread_id, created_at);

alter table public.message_threads enable row level security;
alter table public.messages enable row level security;

-- Coachs que le tuteur peut contacter pour un joueur.
create or replace function public.contactable_coaches(p_player_id uuid)
returns table (coach_id uuid, full_name text)
language sql
security definer
set search_path = public
stable
as $$
  select distinct pr.id, pr.full_name
  from public.players pl
  join public.coach_team_assignments a
    on a.team = '*' or a.team = public.player_team_label(pl.team, pl.category)
  join public.profiles pr on pr.id = a.coach_user_id and pr.role = 'coach'
  where pl.id = p_player_id
    and exists (select 1 from public.player_guardians pg
                where pg.player_id = pl.id and pg.guardian_id = auth.uid());
$$;
revoke all on function public.contactable_coaches(uuid) from public, anon;
grant execute on function public.contactable_coaches(uuid) to authenticated;

drop policy if exists "Participants read threads" on public.message_threads;
create policy "Participants read threads" on public.message_threads for select
  using (guardian_id = auth.uid() or coach_id = auth.uid() or public.get_my_role() in ('admin', 'president'));

drop policy if exists "Guardian opens thread" on public.message_threads;
create policy "Guardian opens thread" on public.message_threads for insert
  with check (
    guardian_id = auth.uid()
    and exists (select 1 from public.contactable_coaches(player_id) c where c.coach_id = message_threads.coach_id)
  );

drop policy if exists "Participants read messages" on public.messages;
create policy "Participants read messages" on public.messages for select
  using (
    public.get_my_role() in ('admin', 'president')
    or (not is_hidden and exists (select 1 from public.message_threads t
        where t.id = messages.thread_id and (t.guardian_id = auth.uid() or t.coach_id = auth.uid())))
  );

drop policy if exists "Participants write messages" on public.messages;
create policy "Participants write messages" on public.messages for insert
  with check (
    sender_id = auth.uid()
    and exists (select 1 from public.message_threads t
        where t.id = messages.thread_id and (t.guardian_id = auth.uid() or t.coach_id = auth.uid()))
  );

drop policy if exists "Admins moderate messages" on public.messages;
create policy "Admins moderate messages" on public.messages for update
  using (public.get_my_role() in ('admin', 'president'))
  with check (public.get_my_role() in ('admin', 'president'));
