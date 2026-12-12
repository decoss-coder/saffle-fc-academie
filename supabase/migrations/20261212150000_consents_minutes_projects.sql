-- L7 consentements numériques, L9 procès-verbaux et suivi de projets.
-- Retour arrière : 20261212150000_consents_minutes_projects.ROLLBACK.md

create table if not exists public.player_consents (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  kind text not null check (kind in ('image_rights', 'outing', 'medical')),
  granted boolean not null,
  signed_by uuid not null references public.profiles(id),
  signed_at timestamptz not null default now(),
  unique (player_id, kind)
);
alter table public.player_consents enable row level security;

drop policy if exists "Read consents" on public.player_consents;
create policy "Read consents" on public.player_consents for select
  using (public.can_access_player(player_id));

drop policy if exists "Guardians sign consents" on public.player_consents;
create policy "Guardians sign consents" on public.player_consents for insert
  with check (
    signed_by = auth.uid()
    and exists (select 1 from public.player_guardians pg
                where pg.player_id = player_consents.player_id and pg.guardian_id = auth.uid())
  );

drop policy if exists "Guardians update consents" on public.player_consents;
create policy "Guardians update consents" on public.player_consents for update
  using (exists (select 1 from public.player_guardians pg
                 where pg.player_id = player_consents.player_id and pg.guardian_id = auth.uid()))
  with check (signed_by = auth.uid());

create table if not exists public.meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  meeting_date date not null,
  title text not null,
  attendees text,
  decisions text not null,
  responsible text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.club_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  owner_name text,
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.meeting_minutes enable row level security;
alter table public.club_projects enable row level security;

drop policy if exists "Committee reads minutes" on public.meeting_minutes;
create policy "Committee reads minutes" on public.meeting_minutes for select
  using (public.is_finance_viewer());
drop policy if exists "Board writes minutes" on public.meeting_minutes;
create policy "Board writes minutes" on public.meeting_minutes for all
  using (public.get_my_role() in ('admin', 'president', 'board'))
  with check (public.get_my_role() in ('admin', 'president', 'board'));

drop policy if exists "Committee reads projects" on public.club_projects;
create policy "Committee reads projects" on public.club_projects for select
  using (public.is_finance_viewer());
drop policy if exists "Board writes projects" on public.club_projects;
create policy "Board writes projects" on public.club_projects for all
  using (public.get_my_role() in ('admin', 'president', 'board'))
  with check (public.get_my_role() in ('admin', 'president', 'board'));
