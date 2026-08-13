# Rollback — 20260813130000_paydunya_attach_no_wave_mirror.sql

Réappliquer les corps `attach_paydunya_checkout` /
`attach_committee_paydunya_checkout` de
`20260811120100_paydunya_payments.sql` (et garde-fous token de
`20260811123000_paydunya_attach_token_guard.sql` si besoin), qui
réécrivaient encore `wave_checkout_url` / `reference` /
`external_reference` / `wave_session_id`.
