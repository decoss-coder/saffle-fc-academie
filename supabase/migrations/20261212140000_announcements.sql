-- L5 — Annonces ciblées (club / équipe) avec accusé de lecture.
-- La messagerie coach ↔ parent n'est PAS incluse : la règle de protection des mineurs reste à valider.
-- Retour arrière : 20261212140000_announcements.ROLLBACK.md

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  audience text not null default 'club' check (audience in ('club', 'team')),
  team text,
  is_important boolean not null default false,
  author_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((audience = 'team') = (team is not null))
);

create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

alter table public.announcements enable row level security;
alter table public.announcement_reads enable row level security;

create or replace function public.can_read_announcement(p_audience text, p_team text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select auth.uid() is not null and (
    p_audience = 'club'
    or public.get_my_role() in ('admin', 'president', 'communication')
    or (public.get_my_role() = 'coach' and public.coach_can_access_team(p_team))
    or exists (
      select 1 from public.players pl
      where public.player_team_label(pl.team, pl.category) = p_team
        and (pl.user_id = auth.uid()
             or exists (select 1 from public.player_guardians pg
                        where pg.player_id = pl.id and pg.guardian_id = auth.uid()))
    )
  );
$$;
revoke all on function public.can_read_announcement(text, text) from public;
grant execute on function public.can_read_announcement(text, text) to authenticated;

drop policy if exists "Read announcements" on public.announcements;
create policy "Read announcements" on public.announcements for select
  using (public.can_read_announcement(audience, team));

drop policy if exists "Publish announcements" on public.announcements;
create policy "Publish announcements" on public.announcements for insert
  with check (
    author_id = auth.uid() and (
      public.get_my_role() in ('admin', 'president', 'communication')
      or (public.get_my_role() = 'coach' and audience = 'team' and public.coach_can_access_team(team))
    )
  );

drop policy if exists "Delete own or admin announcements" on public.announcements;
create policy "Delete own or admin announcements" on public.announcements for delete
  using (author_id = auth.uid() or public.get_my_role() in ('admin', 'president'));

drop policy if exists "Own reads" on public.announcement_reads;
create policy "Own reads" on public.announcement_reads for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Authors see reads" on public.announcement_reads;
create policy "Authors see reads" on public.announcement_reads for select
  using (exists (select 1 from public.announcements a
                 where a.id = announcement_id
                   and (a.author_id = auth.uid() or public.get_my_role() in ('admin', 'president'))));
