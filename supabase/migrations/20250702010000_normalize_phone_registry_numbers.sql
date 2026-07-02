-- Normalize phone handling and add stable member ids for admin routes.
-- Phone remains the activation/contact key, but URLs use phone_registry.id.

alter table public.phone_registry
  add column if not exists id uuid default gen_random_uuid();

update public.phone_registry
set id = gen_random_uuid()
where id is null;

alter table public.phone_registry
  alter column id set not null;

create unique index if not exists phone_registry_id_key
  on public.phone_registry (id);

create or replace function public.normalize_phone(raw text)
returns text
language plpgsql
immutable
as $$
declare
  digits text;
begin
  if raw is null or btrim(raw) = '' then
    return null;
  end if;

  digits := regexp_replace(raw, '[^0-9]', '', 'g');

  if digits like '00%' and length(digits) > 11 then
    digits := substring(digits from 3);
  end if;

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

do $$
declare
  rec public.phone_registry%rowtype;
  v_target text;
begin
  for rec in
    select *
    from public.phone_registry
    where phone_normalized is not null
      and phone_normalized !~ '^\+'
  loop
    v_target := public.normalize_phone(rec.phone_normalized);

    if v_target is null or v_target = rec.phone_normalized then
      continue;
    end if;

    insert into public.phone_registry (
      id,
      phone_normalized,
      role,
      full_name,
      player_id,
      linked_user_id,
      created_at,
      updated_at,
      position_title
    )
    values (
      rec.id,
      v_target,
      rec.role,
      rec.full_name,
      rec.player_id,
      rec.linked_user_id,
      rec.created_at,
      now(),
      rec.position_title
    )
    on conflict (phone_normalized) do update
    set
      role = coalesce(phone_registry.role, excluded.role),
      full_name = coalesce(phone_registry.full_name, excluded.full_name),
      player_id = coalesce(phone_registry.player_id, excluded.player_id),
      linked_user_id = coalesce(phone_registry.linked_user_id, excluded.linked_user_id),
      position_title = coalesce(phone_registry.position_title, excluded.position_title),
      updated_at = now();

    update public.committee_dues
    set member_phone = v_target
    where member_phone = rec.phone_normalized;

    update public.staff_salary_lines
    set beneficiary_phone = v_target
    where beneficiary_phone = rec.phone_normalized;

    update public.profiles
    set phone = v_target, updated_at = now()
    where phone = rec.phone_normalized;

    delete from public.phone_registry
    where phone_normalized = rec.phone_normalized;
  end loop;
end;
$$;

alter table public.committee_dues
  drop constraint if exists committee_dues_member_phone_fkey;

alter table public.committee_dues
  add constraint committee_dues_member_phone_fkey
  foreign key (member_phone)
  references public.phone_registry (phone_normalized)
  on update cascade
  on delete cascade;

alter table public.staff_salary_lines
  drop constraint if exists staff_salary_lines_beneficiary_phone_fkey;

alter table public.staff_salary_lines
  add constraint staff_salary_lines_beneficiary_phone_fkey
  foreign key (beneficiary_phone)
  references public.phone_registry (phone_normalized)
  on update cascade
  on delete cascade;
