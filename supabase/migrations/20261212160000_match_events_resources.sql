-- L11 composition et événements de match ; L12 réservation de ressources sans chevauchement.
-- Retour arrière : 20261212160000_match_events_resources.ROLLBACK.md

create table if not exists public.match_lineups (
  match_id uuid not null references public.club_matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null check (role in ('starter', 'sub')),
  primary key (match_id, player_id)
);

create table if not exists public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.club_matches(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  event_type text not null check (event_type in ('goal', 'assist', 'yellow', 'red')),
  minute smallint check (minute between 0 and 130),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists match_events_player_idx on public.match_events (player_id, event_type);

alter table public.match_lineups enable row level security;
alter table public.match_events enable row level security;

drop policy if exists "Read lineups" on public.match_lineups;
create policy "Read lineups" on public.match_lineups for select using (public.can_access_player(player_id));
drop policy if exists "Write lineups" on public.match_lineups;
create policy "Write lineups" on public.match_lineups for all
  using (exists (select 1 from public.players pl where pl.id = player_id
                 and public.staff_can_write_player_row(pl.team, pl.category)))
  with check (exists (select 1 from public.players pl where pl.id = player_id
                      and public.staff_can_write_player_row(pl.team, pl.category)));

drop policy if exists "Read events" on public.match_events;
create policy "Read events" on public.match_events for select using (public.can_access_player(player_id));
drop policy if exists "Write events" on public.match_events;
create policy "Write events" on public.match_events for all
  using (exists (select 1 from public.players pl where pl.id = player_id
                 and public.staff_can_write_player_row(pl.team, pl.category)))
  with check (exists (select 1 from public.players pl where pl.id = player_id
                      and public.staff_can_write_player_row(pl.team, pl.category)));

create extension if not exists btree_gist;

create table if not exists public.club_resources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('field', 'vehicle', 'room')),
  is_active boolean not null default true
);

create table if not exists public.resource_bookings (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.club_resources(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  purpose text not null,
  transport_request_id uuid references public.transport_requests(id) on delete set null,
  booked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (resource_id with =, tstzrange(starts_at, ends_at) with &&)
);

alter table public.club_resources enable row level security;
alter table public.resource_bookings enable row level security;

drop policy if exists "Staff read resources" on public.club_resources;
create policy "Staff read resources" on public.club_resources for select using (public.is_club_operations_viewer());
drop policy if exists "Logistics manage resources" on public.club_resources;
create policy "Logistics manage resources" on public.club_resources for all
  using (public.get_my_role() in ('admin', 'president', 'logistics'))
  with check (public.get_my_role() in ('admin', 'president', 'logistics'));

drop policy if exists "Staff read bookings" on public.resource_bookings;
create policy "Staff read bookings" on public.resource_bookings for select using (public.is_club_operations_viewer());
drop policy if exists "Staff book resources" on public.resource_bookings;
create policy "Staff book resources" on public.resource_bookings for insert
  with check (booked_by = auth.uid() and public.get_my_role() in ('admin', 'president', 'coach', 'logistics'));
drop policy if exists "Owner or logistics delete bookings" on public.resource_bookings;
create policy "Owner or logistics delete bookings" on public.resource_bookings for delete
  using (booked_by = auth.uid() or public.get_my_role() in ('admin', 'president', 'logistics'));

insert into public.club_resources (name, kind)
select v.name, v.kind from (values ('Terrain principal', 'field'), ('Minibus', 'vehicle'), ('Salle de réunion', 'room')) as v(name, kind)
where not exists (select 1 from public.club_resources);
