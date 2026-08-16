# Rollback — `20260811120100_paydunya_payments` (+ enum `20260811120000`)

Pré-lancement : préférer **restore d'un backup** pris avant apply si la base
de recette est jetable. Sinon procéder dans l'ordre ci-dessous.

## A. Objets applicatifs (réversible proprement)

Exécuter en SQL (service role / dashboard) :

```sql
-- RPC système + prepare/attach
drop function if exists public.confirm_committee_payment_from_provider(uuid, numeric, text, text);
drop function if exists public.attach_committee_paydunya_checkout(uuid, text, text);
drop function if exists public.prepare_committee_paydunya_payment(uuid, numeric, text);
drop function if exists public.confirm_payment_from_provider(uuid, numeric, text, text);
drop function if exists public.attach_paydunya_checkout(uuid, text, text);
drop function if exists public.prepare_paydunya_payment(uuid, numeric, text);

-- Restore prior confirm_* / initiate_wave_* from git history
-- (files: 20250630250000_convocations_payments.sql, 20250630340000_payments_committee_salaries.sql)
-- or re-apply those function bodies from the previous migration revision.

drop table if exists public.payment_reconciliation_alerts;
drop table if exists public.app_settings;

drop index if exists public.payments_client_reference_uidx;
drop index if exists public.payments_provider_token_uidx;
drop index if exists public.committee_due_payments_client_reference_uidx;
drop index if exists public.committee_due_payments_provider_token_uidx;

alter table public.payments
  drop column if exists client_reference,
  drop column if exists provider_token,
  drop column if exists checkout_url,
  drop column if exists payment_channel,
  drop column if exists validation_source;

alter table public.committee_due_payments
  drop column if exists client_reference,
  drop column if exists provider_token,
  drop column if exists checkout_url,
  drop column if exists payment_channel,
  drop column if exists validation_source,
  drop column if exists validated_by,
  drop column if exists validated_at;

-- Restore CHECK payment_method without paydunya on committee / budget / salaries
-- (re-run constraint definitions from 20250630320000 / 20250630340000).

-- Restore RLS "Create payments" to wave-only (see repair_policies.sql pre-change).
```

Puis restaurer les corps de `confirm_payment`, `confirm_committee_payment`,
`initiate_wave_payment`, `initiate_committee_wave_payment` depuis les migrations
antérieures (git).

## B. Enum `payment_method` — difficulté connue

PostgreSQL **ne permet pas** `ALTER TYPE ... DROP VALUE`.

Options pré-lancement :

1. **Restore backup** de la base (recommandé si aucune donnée critique).
2. **Recréer le type** :
   - créer `payment_method_new` sans `paydunya` ;
   - `ALTER TABLE ... ALTER COLUMN ... TYPE payment_method_new USING ...`
     (échoue s'il existe encore des lignes `paydunya` — les migrer ou supprimer
     d'abord) ;
   - drop `payment_method` ; rename `payment_method_new`.
3. Laisser la valeur `paydunya` orpheline dans l'enum (inoffensif si plus aucune
   ligne ni code ne l'utilise) jusqu'à un reset de base.

La migration enum est isolée dans `20260811120000_paydunya_payment_method_enum.sql`
justement pour limiter le blast radius et documenter ce point.
