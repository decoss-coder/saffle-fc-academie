-- Guard: refuse overwriting an already-attached PayDunya provider_token.
-- Idempotent when the same token is re-attached.
-- Applies on top of 20260811120100_paydunya_payments.sql for databases that
-- already ran T1 before this guard existed.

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
