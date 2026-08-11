-- PayDunya: add enum value alone (must commit before use in later statements).
-- See PostgreSQL restriction on using a newly added enum value in the same transaction.
alter type public.payment_method add value if not exists 'paydunya';
