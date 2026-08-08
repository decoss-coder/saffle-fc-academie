-- Correctifs sécurité : search_path fixé sur 3 fonctions + policy manquante sur payment_audit_logs

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.normalize_phone(raw text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  digits text;
begin
  if raw is null or btrim(raw) = '' then
    return null;
  end if;

  digits := regexp_replace(raw, '[^0-9]', '', 'g');

  if length(digits) = 10 and digits like '0%' then
    digits := '225' || digits;
  elsif length(digits) = 13 and digits like '225%' then
    null;
  elsif length(digits) = 12 and digits like '225%' then
    null;
  end if;

  if length(digits) < 11 then
    return null;
  end if;

  return '+' || digits;
end;
$$;

create or replace function public.is_committee_registry_role(r public.user_role)
returns boolean
language sql
immutable
set search_path = public
as $$
  select r in (
    'president', 'board', 'treasurer',
    'communication', 'logistics', 'admin'
  );
$$;

-- payment_audit_logs avait RLS activée sans aucune policy : invisible même pour les admins
create policy "Staff view payment audit logs"
  on public.payment_audit_logs for select
  using (public.get_my_role() in ('admin', 'treasurer', 'president'));
