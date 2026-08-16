-- PayDunya payments foundation (ADR-0021 / features/2026-08-paydunya T1)
-- Depends on: 20260811120000_paydunya_payment_method_enum.sql
--
-- ROLLBACK: see supabase/migrations/20260811120100_paydunya_payments.ROLLBACK.md

-- ─── 1. app_settings ─────────────────────────────────────────────────────
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

alter table public.app_settings enable row level security;

drop policy if exists "Authenticated read app_settings" on public.app_settings;
create policy "Authenticated read app_settings"
  on public.app_settings for select
  to authenticated
  using (true);

drop policy if exists "Admin write app_settings" on public.app_settings;
create policy "Admin write app_settings"
  on public.app_settings for all
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

insert into public.app_settings (key, value)
values
  ('paydunya_enabled', 'false'),
  ('wave_direct_enabled', 'false')
on conflict (key) do nothing;

-- ─── 3. payments — provider-agnostic columns ─────────────────────────────
alter table public.payments
  add column if not exists client_reference text,
  add column if not exists provider_token text,
  add column if not exists checkout_url text,
  add column if not exists payment_channel text,
  add column if not exists validation_source text not null default 'manual';

alter table public.payments
  drop constraint if exists payments_validation_source_check;

alter table public.payments
  add constraint payments_validation_source_check
  check (validation_source in ('manual', 'paydunya_ipn'));

-- Backfill from Wave columns / references (pre-launch safe)
update public.payments
set
  checkout_url = coalesce(checkout_url, wave_checkout_url),
  provider_token = coalesce(provider_token, nullif(external_reference, ''), nullif(reference, ''))
where checkout_url is null
   or provider_token is null;

create unique index if not exists payments_client_reference_uidx
  on public.payments (client_reference)
  where client_reference is not null;

create unique index if not exists payments_provider_token_uidx
  on public.payments (provider_token)
  where provider_token is not null;

-- RLS: allow parent/player pending inserts for paydunya as well as wave
drop policy if exists "Create payments" on public.payments;
create policy "Create payments"
  on public.payments for insert
  with check (
    public.get_my_role() in ('admin', 'treasurer', 'president')
    or (
      payer_user_id = auth.uid()
      and status = 'pending'
      and payment_method in ('wave', 'paydunya')
      and (
        exists (
          select 1 from public.player_guardians pg
          where pg.player_id = payments.player_id and pg.guardian_id = auth.uid()
        )
        or exists (
          select 1 from public.players pl
          where pl.id = payments.player_id and pl.user_id = auth.uid()
        )
      )
    )
  );

-- ─── 4. committee_due_payments ───────────────────────────────────────────
alter table public.committee_due_payments
  drop constraint if exists committee_due_payments_payment_method_check;

alter table public.committee_due_payments
  add constraint committee_due_payments_payment_method_check
  check (payment_method in ('wave', 'cash', 'bank_transfer', 'other', 'paydunya'));

alter table public.committee_due_payments
  add column if not exists client_reference text,
  add column if not exists provider_token text,
  add column if not exists checkout_url text,
  add column if not exists payment_channel text,
  add column if not exists validation_source text not null default 'manual',
  add column if not exists validated_by uuid references public.profiles (id) on delete set null,
  add column if not exists validated_at timestamptz;

alter table public.committee_due_payments
  drop constraint if exists committee_due_payments_validation_source_check;

alter table public.committee_due_payments
  add constraint committee_due_payments_validation_source_check
  check (validation_source in ('manual', 'paydunya_ipn'));

update public.committee_due_payments
set
  checkout_url = coalesce(checkout_url, wave_checkout_url),
  provider_token = coalesce(provider_token, wave_session_id)
where checkout_url is null
   or provider_token is null;

create unique index if not exists committee_due_payments_client_reference_uidx
  on public.committee_due_payments (client_reference)
  where client_reference is not null;

create unique index if not exists committee_due_payments_provider_token_uidx
  on public.committee_due_payments (provider_token)
  where provider_token is not null;

-- Budget / salary CHECKs: allow paydunya for consistency (not used by cotisation flow)
alter table public.budget_receipts
  drop constraint if exists budget_receipts_payment_method_check;
alter table public.budget_receipts
  add constraint budget_receipts_payment_method_check
  check (payment_method in ('wave', 'cash', 'bank_transfer', 'other', 'paydunya'));

alter table public.budget_expenses
  drop constraint if exists budget_expenses_payment_method_check;
alter table public.budget_expenses
  add constraint budget_expenses_payment_method_check
  check (payment_method in ('wave', 'cash', 'bank_transfer', 'other', 'paydunya'));

-- staff_salary_lines may have the same check
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'staff_salary_lines'
      and column_name = 'payment_method'
  ) then
    alter table public.staff_salary_lines
      drop constraint if exists staff_salary_lines_payment_method_check;
    alter table public.staff_salary_lines
      add constraint staff_salary_lines_payment_method_check
      check (
        payment_method is null
        or payment_method in ('wave', 'cash', 'bank_transfer', 'other', 'paydunya')
      );
  end if;
end $$;

-- ─── 5. payment_reconciliation_alerts ────────────────────────────────────
create table if not exists public.payment_reconciliation_alerts (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'paydunya',
  provider_token text,
  client_reference text,
  amount numeric(12,2),
  currency text,
  kind text,
  payload_summary jsonb,
  status text not null default 'open'
    check (status in ('open', 'resolved', 'ignored')),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists payment_reconciliation_alerts_status_idx
  on public.payment_reconciliation_alerts (status, created_at desc);

alter table public.payment_reconciliation_alerts enable row level security;

drop policy if exists "Finance read reconciliation alerts" on public.payment_reconciliation_alerts;
create policy "Finance read reconciliation alerts"
  on public.payment_reconciliation_alerts for select
  to authenticated
  using (public.get_my_role() in ('admin', 'treasurer', 'president'));

drop policy if exists "Finance update reconciliation alerts" on public.payment_reconciliation_alerts;
create policy "Finance update reconciliation alerts"
  on public.payment_reconciliation_alerts for update
  to authenticated
  using (public.get_my_role() in ('admin', 'treasurer', 'president'))
  with check (public.get_my_role() in ('admin', 'treasurer', 'president'));

-- Inserts come from service_role (IPN); no authenticated insert policy.

-- ─── 6. Human confirm_* — overpay guard ──────────────────────────────────
create or replace function public.confirm_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_due public.player_dues%rowtype;
  v_new_paid numeric;
  v_new_status public.due_status;
begin
  if public.get_my_role() not in ('admin', 'treasurer', 'president') then
    raise exception 'not_authorized';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'invalid_status';
  end if;

  select * into v_due from public.player_dues where id = v_payment.player_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  if v_due.amount_paid + v_payment.amount > v_due.amount_due then
    insert into public.payment_audit_logs (payment_id, user_id, action, new_values)
    values (
      p_payment_id,
      auth.uid(),
      'confirm_rejected_overpay',
      jsonb_build_object(
        'amount', v_payment.amount,
        'amount_paid', v_due.amount_paid,
        'amount_due', v_due.amount_due
      )
    );
    raise exception 'amount_exceeds_due';
  end if;

  update public.payments
  set
    status = 'completed',
    validated_at = now(),
    validated_by = auth.uid(),
    validation_source = 'manual',
    paid_at = coalesce(paid_at, now()),
    receipt_number = coalesce(
      receipt_number,
      'REC-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(p_payment_id::text, '-', ''), 1, 6))
    ),
    updated_at = now()
  where id = p_payment_id;

  v_new_paid := v_due.amount_paid + v_payment.amount;

  if v_new_paid >= v_due.amount_due then
    v_new_status := 'paid';
  elsif v_new_paid > 0 then
    v_new_status := 'partial';
  else
    v_new_status := v_due.status;
  end if;

  update public.player_dues
  set amount_paid = v_new_paid, status = v_new_status, updated_at = now()
  where id = v_due.id;

  insert into public.payment_audit_logs (payment_id, user_id, action, new_values)
  values (
    p_payment_id,
    auth.uid(),
    'confirmed',
    jsonb_build_object('amount', v_payment.amount, 'due_id', v_payment.player_due_id)
  );
end;
$$;

create or replace function public.confirm_committee_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.committee_due_payments%rowtype;
  v_due public.committee_dues%rowtype;
  v_new_paid numeric;
  v_new_status text;
begin
  if public.get_my_role() not in ('admin', 'treasurer', 'president') then
    raise exception 'not_authorized';
  end if;

  select * into v_payment from public.committee_due_payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'invalid_status';
  end if;

  select * into v_due from public.committee_dues where id = v_payment.committee_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  if v_due.amount_paid + v_payment.amount > v_due.amount_due then
    raise exception 'amount_exceeds_due';
  end if;

  update public.committee_due_payments
  set
    status = 'completed',
    paid_at = coalesce(paid_at, now()),
    validated_at = now(),
    validated_by = auth.uid(),
    validation_source = 'manual',
    receipt_number = coalesce(
      receipt_number,
      'REC-C-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(p_payment_id::text, '-', ''), 1, 6))
    )
  where id = p_payment_id;

  v_new_paid := v_due.amount_paid + v_payment.amount;

  if v_new_paid >= v_due.amount_due then
    v_new_status := 'paid';
  elsif v_new_paid > 0 then
    v_new_status := 'partial';
  else
    v_new_status := 'pending';
  end if;

  update public.committee_dues
  set amount_paid = v_new_paid, status = v_new_status, updated_at = now()
  where id = v_due.id;
end;
$$;

-- ─── 7. Wave initiate — also fill provider-agnostic columns ───────────────
create or replace function public.initiate_wave_payment(
  p_due_id uuid,
  p_amount numeric,
  p_wave_session_id text,
  p_wave_checkout_url text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_due public.player_dues%rowtype;
  v_role public.user_role;
  v_payment_id uuid;
  v_payer_type public.payer_type;
begin
  if p_amount < 100 then
    raise exception 'minimum_amount';
  end if;

  select * into v_due from public.player_dues where id = p_due_id;
  if not found then
    raise exception 'due_not_found';
  end if;

  if v_due.remaining_amount <= 0 then
    raise exception 'already_paid';
  end if;

  if p_amount > v_due.remaining_amount then
    raise exception 'amount_too_high';
  end if;

  v_role := public.get_my_role();

  if v_role in ('admin', 'treasurer', 'president') then
    v_payer_type := case v_role
      when 'treasurer' then 'treasurer'::public.payer_type
      else 'admin'::public.payer_type
    end;
  elsif exists (
    select 1 from public.player_guardians pg
    where pg.player_id = v_due.player_id and pg.guardian_id = auth.uid()
  ) then
    v_payer_type := 'parent';
  elsif exists (
    select 1 from public.players pl
    where pl.id = v_due.player_id and pl.user_id = auth.uid()
  ) then
    v_payer_type := 'player';
  else
    raise exception 'not_authorized';
  end if;

  insert into public.payments (
    player_due_id,
    player_id,
    payer_user_id,
    payer_type,
    amount,
    payment_method,
    status,
    reference,
    external_reference,
    wave_checkout_url,
    client_reference,
    provider_token,
    checkout_url,
    validation_source
  ) values (
    p_due_id,
    v_due.player_id,
    auth.uid(),
    v_payer_type,
    p_amount,
    'wave',
    'pending',
    p_wave_session_id,
    p_wave_session_id,
    p_wave_checkout_url,
    'wave-' || p_due_id::text || '-' || replace(gen_random_uuid()::text, '-', ''),
    p_wave_session_id,
    p_wave_checkout_url,
    'manual'
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

create or replace function public.initiate_committee_wave_payment(
  p_due_id uuid,
  p_amount numeric,
  p_wave_session_id text,
  p_wave_checkout_url text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_due public.committee_dues%rowtype;
  v_payment_id uuid;
  v_is_treasurer boolean;
  v_is_member boolean;
begin
  select * into v_due from public.committee_dues where id = p_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  v_is_treasurer := public.get_my_role() in ('admin', 'treasurer', 'president');
  v_is_member := exists (
    select 1 from public.phone_registry pr
    where pr.phone_normalized = v_due.member_phone
      and pr.linked_user_id = auth.uid()
  );

  if not v_is_treasurer and not v_is_member then
    raise exception 'not_authorized';
  end if;

  if p_amount < 100 then
    raise exception 'minimum_amount';
  end if;

  if p_amount > (v_due.amount_due - v_due.amount_paid) then
    raise exception 'amount_too_high';
  end if;

  insert into public.committee_due_payments (
    committee_due_id,
    amount,
    payment_method,
    status,
    wave_session_id,
    wave_checkout_url,
    payer_user_id,
    recorded_by,
    client_reference,
    provider_token,
    checkout_url,
    validation_source
  ) values (
    p_due_id,
    p_amount,
    'wave',
    'pending',
    p_wave_session_id,
    p_wave_checkout_url,
    auth.uid(),
    auth.uid(),
    'wave-comite-' || p_due_id::text || '-' || replace(gen_random_uuid()::text, '-', ''),
    p_wave_session_id,
    p_wave_checkout_url,
    'manual'
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

-- ─── 8. PayDunya prepare / attach / confirm (system) ─────────────────────
create or replace function public.prepare_paydunya_payment(
  p_due_id uuid,
  p_amount numeric,
  p_client_reference text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_due public.player_dues%rowtype;
  v_role public.user_role;
  v_payment_id uuid;
  v_payer_type public.payer_type;
begin
  if coalesce(trim(p_client_reference), '') = '' then
    raise exception 'client_reference_required';
  end if;

  if p_amount < 100 then
    raise exception 'minimum_amount';
  end if;

  select * into v_due from public.player_dues where id = p_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  if v_due.remaining_amount <= 0 then
    raise exception 'already_paid';
  end if;

  if p_amount > v_due.remaining_amount then
    raise exception 'amount_too_high';
  end if;

  v_role := public.get_my_role();

  if v_role in ('admin', 'treasurer', 'president') then
    v_payer_type := case v_role
      when 'treasurer' then 'treasurer'::public.payer_type
      else 'admin'::public.payer_type
    end;
  elsif exists (
    select 1 from public.player_guardians pg
    where pg.player_id = v_due.player_id and pg.guardian_id = auth.uid()
  ) then
    v_payer_type := 'parent';
  elsif exists (
    select 1 from public.players pl
    where pl.id = v_due.player_id and pl.user_id = auth.uid()
  ) then
    v_payer_type := 'player';
  else
    raise exception 'not_authorized';
  end if;

  insert into public.payments (
    player_due_id,
    player_id,
    payer_user_id,
    payer_type,
    amount,
    payment_method,
    status,
    client_reference,
    validation_source
  ) values (
    p_due_id,
    v_due.player_id,
    auth.uid(),
    v_payer_type,
    p_amount,
    'paydunya',
    'pending',
    p_client_reference,
    'manual'
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke all on function public.prepare_paydunya_payment(uuid, numeric, text) from public;
grant execute on function public.prepare_paydunya_payment(uuid, numeric, text) to authenticated;

create or replace function public.attach_paydunya_checkout(
  p_payment_id uuid,
  p_provider_token text,
  p_checkout_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
begin
  if coalesce(trim(p_provider_token), '') = '' or coalesce(trim(p_checkout_url), '') = '' then
    raise exception 'checkout_required';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.payment_method <> 'paydunya' then
    raise exception 'invalid_method';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'invalid_status';
  end if;

  -- Owner, finance staff, or service_role (auth.uid() null)
  if auth.uid() is not null
     and v_payment.payer_user_id is distinct from auth.uid()
     and public.get_my_role() not in ('admin', 'treasurer', 'president')
  then
    raise exception 'not_authorized';
  end if;

  -- Idempotent attach: same token = no-op; different token = refuse
  if v_payment.provider_token is not null then
    if v_payment.provider_token = p_provider_token then
      return;
    end if;
    raise exception 'token_already_attached';
  end if;

  update public.payments
  set
    provider_token = p_provider_token,
    checkout_url = p_checkout_url,
    wave_checkout_url = coalesce(wave_checkout_url, p_checkout_url),
    external_reference = coalesce(external_reference, p_provider_token),
    reference = coalesce(reference, p_provider_token),
    updated_at = now()
  where id = p_payment_id;
end;
$$;

revoke all on function public.attach_paydunya_checkout(uuid, text, text) from public;
grant execute on function public.attach_paydunya_checkout(uuid, text, text) to authenticated;
grant execute on function public.attach_paydunya_checkout(uuid, text, text) to service_role;

create or replace function public.confirm_payment_from_provider(
  p_payment_id uuid,
  p_amount numeric,
  p_channel text default null,
  p_provider_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_due public.player_dues%rowtype;
  v_new_paid numeric;
  v_new_status public.due_status;
begin
  -- Callable only via service_role grant; no human role check.

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.status = 'completed' then
    return jsonb_build_object('success', true, 'already_confirmed', true);
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'invalid_status';
  end if;

  if p_amount is null or round(p_amount) <> round(v_payment.amount) then
    raise exception 'amount_mismatch';
  end if;

  select * into v_due from public.player_dues where id = v_payment.player_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  if v_due.amount_paid + v_payment.amount > v_due.amount_due then
    insert into public.payment_audit_logs (payment_id, user_id, action, new_values)
    values (
      p_payment_id,
      null,
      'confirm_rejected_overpay',
      jsonb_build_object(
        'amount', v_payment.amount,
        'amount_paid', v_due.amount_paid,
        'amount_due', v_due.amount_due,
        'source', 'paydunya_ipn'
      )
    );
    raise exception 'amount_exceeds_due';
  end if;

  update public.payments
  set
    status = 'completed',
    validated_at = now(),
    validated_by = null,
    validation_source = 'paydunya_ipn',
    payment_channel = coalesce(p_channel, payment_channel),
    provider_token = coalesce(provider_token, p_provider_token),
    paid_at = coalesce(paid_at, now()),
    receipt_number = coalesce(
      receipt_number,
      'REC-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(p_payment_id::text, '-', ''), 1, 6))
    ),
    updated_at = now()
  where id = p_payment_id;

  v_new_paid := v_due.amount_paid + v_payment.amount;

  if v_new_paid >= v_due.amount_due then
    v_new_status := 'paid';
  elsif v_new_paid > 0 then
    v_new_status := 'partial';
  else
    v_new_status := v_due.status;
  end if;

  update public.player_dues
  set amount_paid = v_new_paid, status = v_new_status, updated_at = now()
  where id = v_due.id;

  insert into public.payment_audit_logs (payment_id, user_id, action, new_values)
  values (
    p_payment_id,
    null,
    'confirmed_paydunya_ipn',
    jsonb_build_object(
      'amount', v_payment.amount,
      'due_id', v_payment.player_due_id,
      'channel', p_channel
    )
  );

  return jsonb_build_object(
    'success', true,
    'already_confirmed', false,
    'player_id', v_payment.player_id,
    'amount', v_payment.amount,
    'remaining', v_due.amount_due - v_new_paid
  );
end;
$$;

revoke all on function public.confirm_payment_from_provider(uuid, numeric, text, text) from public;
grant execute on function public.confirm_payment_from_provider(uuid, numeric, text, text) to service_role;

-- Committee prepare / attach / confirm system
create or replace function public.prepare_committee_paydunya_payment(
  p_due_id uuid,
  p_amount numeric,
  p_client_reference text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_due public.committee_dues%rowtype;
  v_payment_id uuid;
  v_is_treasurer boolean;
  v_is_member boolean;
begin
  if coalesce(trim(p_client_reference), '') = '' then
    raise exception 'client_reference_required';
  end if;

  select * into v_due from public.committee_dues where id = p_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  v_is_treasurer := public.get_my_role() in ('admin', 'treasurer', 'president');
  v_is_member := exists (
    select 1 from public.phone_registry pr
    where pr.phone_normalized = v_due.member_phone
      and pr.linked_user_id = auth.uid()
  );

  if not v_is_treasurer and not v_is_member then
    raise exception 'not_authorized';
  end if;

  if p_amount < 100 then
    raise exception 'minimum_amount';
  end if;

  if p_amount > (v_due.amount_due - v_due.amount_paid) then
    raise exception 'amount_too_high';
  end if;

  insert into public.committee_due_payments (
    committee_due_id,
    amount,
    payment_method,
    status,
    payer_user_id,
    recorded_by,
    client_reference,
    validation_source
  ) values (
    p_due_id,
    p_amount,
    'paydunya',
    'pending',
    auth.uid(),
    auth.uid(),
    p_client_reference,
    'manual'
  )
  returning id into v_payment_id;

  return v_payment_id;
end;
$$;

revoke all on function public.prepare_committee_paydunya_payment(uuid, numeric, text) from public;
grant execute on function public.prepare_committee_paydunya_payment(uuid, numeric, text) to authenticated;

create or replace function public.attach_committee_paydunya_checkout(
  p_payment_id uuid,
  p_provider_token text,
  p_checkout_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.committee_due_payments%rowtype;
begin
  if coalesce(trim(p_provider_token), '') = '' or coalesce(trim(p_checkout_url), '') = '' then
    raise exception 'checkout_required';
  end if;

  select * into v_payment from public.committee_due_payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.payment_method <> 'paydunya' then
    raise exception 'invalid_method';
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'invalid_status';
  end if;

  if auth.uid() is not null
     and v_payment.payer_user_id is distinct from auth.uid()
     and public.get_my_role() not in ('admin', 'treasurer', 'president')
  then
    raise exception 'not_authorized';
  end if;

  if v_payment.provider_token is not null then
    if v_payment.provider_token = p_provider_token then
      return;
    end if;
    raise exception 'token_already_attached';
  end if;

  update public.committee_due_payments
  set
    provider_token = p_provider_token,
    checkout_url = p_checkout_url,
    wave_session_id = coalesce(wave_session_id, p_provider_token),
    wave_checkout_url = coalesce(wave_checkout_url, p_checkout_url)
  where id = p_payment_id;
end;
$$;

revoke all on function public.attach_committee_paydunya_checkout(uuid, text, text) from public;
grant execute on function public.attach_committee_paydunya_checkout(uuid, text, text) to authenticated;
grant execute on function public.attach_committee_paydunya_checkout(uuid, text, text) to service_role;

create or replace function public.confirm_committee_payment_from_provider(
  p_payment_id uuid,
  p_amount numeric,
  p_channel text default null,
  p_provider_token text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.committee_due_payments%rowtype;
  v_due public.committee_dues%rowtype;
  v_new_paid numeric;
  v_new_status text;
begin
  select * into v_payment from public.committee_due_payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found';
  end if;

  if v_payment.status = 'completed' then
    return jsonb_build_object('success', true, 'already_confirmed', true);
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'invalid_status';
  end if;

  if p_amount is null or round(p_amount) <> round(v_payment.amount) then
    raise exception 'amount_mismatch';
  end if;

  select * into v_due from public.committee_dues where id = v_payment.committee_due_id for update;
  if not found then
    raise exception 'due_not_found';
  end if;

  if v_due.amount_paid + v_payment.amount > v_due.amount_due then
    raise exception 'amount_exceeds_due';
  end if;

  update public.committee_due_payments
  set
    status = 'completed',
    paid_at = coalesce(paid_at, now()),
    validated_at = now(),
    validated_by = null,
    validation_source = 'paydunya_ipn',
    payment_channel = coalesce(p_channel, payment_channel),
    provider_token = coalesce(provider_token, p_provider_token),
    receipt_number = coalesce(
      receipt_number,
      'REC-C-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(p_payment_id::text, '-', ''), 1, 6))
    )
  where id = p_payment_id;

  v_new_paid := v_due.amount_paid + v_payment.amount;

  if v_new_paid >= v_due.amount_due then
    v_new_status := 'paid';
  elsif v_new_paid > 0 then
    v_new_status := 'partial';
  else
    v_new_status := 'pending';
  end if;

  update public.committee_dues
  set amount_paid = v_new_paid, status = v_new_status, updated_at = now()
  where id = v_due.id;

  return jsonb_build_object(
    'success', true,
    'already_confirmed', false,
    'committee_due_id', v_due.id,
    'amount', v_payment.amount,
    'remaining', v_due.amount_due - v_new_paid,
    'member_phone', v_due.member_phone
  );
end;
$$;

revoke all on function public.confirm_committee_payment_from_provider(uuid, numeric, text, text) from public;
grant execute on function public.confirm_committee_payment_from_provider(uuid, numeric, text, text) to service_role;
