-- T11 — stop mirroring PayDunya attach into Wave columns.
-- Readers must use checkout_url / provider_token.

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
  select * into v_payment
  from public.committee_due_payments
  where id = p_payment_id
  for update;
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
    checkout_url = p_checkout_url
  where id = p_payment_id;
end;
$$;
