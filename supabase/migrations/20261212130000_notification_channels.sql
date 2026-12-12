-- L4 — Préférences et file d'envoi (push / SMS / WhatsApp) + rappels de cotisation.
-- Aucun fournisseur SMS/WhatsApp n'est branché : la file `notification_outbox` est remplie, l'envoi reste à brancher.
-- Retour arrière : 20261212130000_notification_channels.ROLLBACK.md

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  push_enabled boolean not null default true,
  sms_enabled boolean not null default false,
  whatsapp_enabled boolean not null default false,
  quiet_start time,
  quiet_end time,
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('push', 'sms', 'whatsapp')),
  title text not null,
  body text not null,
  link text,
  dedupe_key text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamp with time zone,
  unique (user_id, channel, dedupe_key)
);

create index if not exists notification_outbox_status_idx on public.notification_outbox (status, created_at);

alter table public.notification_preferences enable row level security;
alter table public.notification_outbox enable row level security;

drop policy if exists "Own preferences" on public.notification_preferences;
create policy "Own preferences" on public.notification_preferences for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Read own outbox or admin" on public.notification_outbox;
create policy "Read own outbox or admin" on public.notification_outbox for select
  using (user_id = auth.uid() or public.get_my_role() in ('admin', 'president'));
-- Pas de politique d'écriture : seules les fonctions security definer et service_role écrivent.

-- Rappels de cotisation : J-7, J-1 avant l'échéance ; J+3, J+15 après. Un seul rappel par palier (dedupe_key).
create or replace function public.queue_due_reminders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  r record;
begin
  for r in
    select d.id as due_id, d.label, d.remaining_amount, d.due_date,
           pg.guardian_id as user_id,
           (current_date - d.due_date) as days_late
    from public.player_dues d
    join public.player_guardians pg on pg.player_id = d.player_id
    where d.remaining_amount > 0
      and d.due_date is not null
      and (current_date - d.due_date) in (-7, -1, 3, 15)
  loop
    insert into public.notification_outbox (user_id, channel, title, body, link, dedupe_key)
    select r.user_id, c.channel,
           case when r.days_late > 0 then 'Cotisation en retard' else 'Cotisation à régler' end,
           r.label || ' — reste ' || r.remaining_amount::text || ' FCFA (échéance ' || to_char(r.due_date, 'DD/MM/YYYY') || ')',
           '/dashboard/parent/paiements',
           'due:' || r.due_id::text || ':' || r.days_late::text
    from (values ('push'), ('sms'), ('whatsapp')) as c(channel)
    left join public.notification_preferences np on np.user_id = r.user_id
    where (c.channel = 'push' and coalesce(np.push_enabled, true))
       or (c.channel = 'sms' and coalesce(np.sms_enabled, false))
       or (c.channel = 'whatsapp' and coalesce(np.whatsapp_enabled, false))
    on conflict (user_id, channel, dedupe_key) do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.queue_due_reminders() from public, anon, authenticated;
grant execute on function public.queue_due_reminders() to service_role;
