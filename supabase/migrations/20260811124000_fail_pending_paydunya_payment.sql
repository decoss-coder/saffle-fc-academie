-- Allow the payer (or finance staff) to mark a pending PayDunya payment as
-- failed when invoice creation fails definitively (before any provider_token).

create or replace function public.fail_pending_paydunya_payment(
  p_payment_id uuid,
  p_reason text default null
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

  if v_payment.provider_token is not null then
    raise exception 'token_already_attached';
  end if;

  if auth.uid() is not null
     and v_payment.payer_user_id is distinct from auth.uid()
     and public.get_my_role() not in ('admin', 'treasurer', 'president')
  then
    raise exception 'not_authorized';
  end if;

  update public.payments
  set
    status = 'failed',
    cancellation_reason = coalesce(nullif(trim(p_reason), ''), 'paydunya_create_failed'),
    cancelled_at = now(),
    cancelled_by = auth.uid(),
    updated_at = now()
  where id = p_payment_id;

  insert into public.payment_audit_logs (payment_id, user_id, action, new_values, reason)
  values (
    p_payment_id,
    auth.uid(),
    'paydunya_create_failed',
    jsonb_build_object('status', 'failed'),
    coalesce(nullif(trim(p_reason), ''), 'paydunya_create_failed')
  );
end;
$$;

revoke all on function public.fail_pending_paydunya_payment(uuid, text) from public;
grant execute on function public.fail_pending_paydunya_payment(uuid, text) to authenticated;
grant execute on function public.fail_pending_paydunya_payment(uuid, text) to service_role;
