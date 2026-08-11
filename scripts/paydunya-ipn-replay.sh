#!/usr/bin/env bash
# Rejeu local des branches IPN PayDunya — sans sandbox PayDunya.
#
# Prérequis :
#   1. apps/web/.env.local (ou .env à la racine lu par Next) :
#        PAYDUNYA_IPN_ALLOW_MOCK=true
#        SUPABASE_SERVICE_ROLE_KEY=…
#        NEXT_PUBLIC_SUPABASE_URL=…
#   2. Migrations PayDunya appliquées.
#   3. Serveur de dev : npm run dev
#
# Usage :
#   chmod +x scripts/paydunya-ipn-replay.sh
#   ./scripts/paydunya-ipn-replay.sh
#   PAYMENT_TOKEN=… CLIENT_REF=… AMOUNT=10000 \
#     ./scripts/paydunya-ipn-replay.sh --with-db
#
# En-têtes mock — actifs seulement si conjonction :
#   PAYDUNYA_IPN_ALLOW_MOCK=true
#   AND NODE_ENV !== production
#   AND VERCEL_ENV !== production
#   AND PAYDUNYA_MODE !== live
# (sinon mocks ignorés + erreur journalisée si le flag est true hors cadre)
#   x-saffle-mock-confirm        JSON ConfirmInvoiceResult (simule l'appel sortant)
#   x-saffle-force-lookup-error  1  → CRITÈRE A
#   x-saffle-force-alert-fail    1  → CRITÈRE B
#   Réponse : x-saffle-debug-outbound = none|confirm

set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
IPN="$BASE/api/paydunya/ipn"
WITH_DB=0
if [[ "${1:-}" == "--with-db" ]]; then
  WITH_DB=1
fi

pass=0
fail=0

assert_status() {
  local name="$1"
  local expected="$2"
  local got="$3"
  local outbound_expected="$4"
  local outbound_got="$5"
  if [[ "$got" == "$expected" && "$outbound_got" == "$outbound_expected" ]]; then
    echo "  OK  $name → HTTP $got, outbound=$outbound_got"
    pass=$((pass + 1))
  else
    echo "  FAIL $name → HTTP $got (attendu $expected), outbound=$outbound_got (attendu $outbound_expected)"
    fail=$((fail + 1))
  fi
}

# Args after body are extra curl -H flags. Prints: code|outbound|body_snippet
post_ipn() {
  local body="$1"
  shift
  local hdr bodyfile code outbound
  hdr="$(mktemp)"
  bodyfile="$(mktemp)"
  code="$(curl -sS -D "$hdr" -o "$bodyfile" -w "%{http_code}" -X POST "$IPN" \
    -H "Content-Type: application/json" \
    "$@" \
    --data-binary "$body")"
  outbound="$(awk 'BEGIN{IGNORECASE=1} /^x-saffle-debug-outbound:/ {print $2; exit}' "$hdr" | tr -d '\r')"
  outbound="${outbound:-missing}"
  printf '%s|%s|%s\n' "$code" "$outbound" "$(tr '\n' ' ' <"$bodyfile" | head -c 180)"
  rm -f "$hdr" "$bodyfile"
}

read_result() {
  local result="$1"
  CODE="${result%%|*}"
  local rest="${result#*|}"
  OUTBOUND="${rest%%|*}"
}

echo "== IPN replay against $IPN =="
echo "Expect PAYDUNYA_IPN_ALLOW_MOCK=true (sinon x-saffle-debug-outbound=missing)."
echo

echo "1) Token invalide / absent → 400, outbound=none"
read_result "$(post_ipn '{"token":"!!bad"}')"
assert_status "invalid_token" "400" "$CODE" "none" "$OUTBOUND"
read_result "$(post_ipn '{}')"
assert_status "missing_token" "400" "$CODE" "none" "$OUTBOUND"

echo "2) Jeton + référence inconnus (hors préfixe métier) → 404, outbound=none"
read_result "$(post_ipn '{"token":"tok_unknown_abcdef12","custom_data":{"reference":"other-app-ref-1"}}')"
assert_status "unknown_no_prefix" "404" "$CODE" "none" "$OUTBOUND"

echo "4) Vérification mock en timeout → 502, outbound=confirm"
MOCK_TIMEOUT='{"status":"unknown","responseCode":null,"responseText":"paydunya_timeout","invoice":null,"customer":null,"customData":null,"outcome":"unknown"}'
read_result "$(post_ipn \
  '{"token":"tok_timeout_abcdef12","custom_data":{"reference":"pay-player-00000000-0000-0000-0000-000000000001-timeout"}}' \
  -H "x-saffle-mock-confirm: ${MOCK_TIMEOUT}")"
assert_status "verify_timeout" "502" "$CODE" "confirm" "$OUTBOUND"

echo "7) CRITÈRE A — lookup forcé en erreur → 503, outbound=none"
read_result "$(post_ipn \
  '{"token":"tok_lookup_err_abcd","custom_data":{"reference":"pay-player-fixture"}}' \
  -H "x-saffle-force-lookup-error: 1")"
assert_status "critere_A" "503" "$CODE" "none" "$OUTBOUND"

echo "8) CRITÈRE B — orphelin, écriture alerte échoue → 502"
MOCK_OK='{"status":"completed","responseCode":"00","responseText":"ok","invoice":{"total_amount":5000},"customer":null,"customData":{"kind":"player"},"outcome":"received"}'
read_result "$(post_ipn \
  '{"token":"tok_orphan_fail_abcd","custom_data":{"reference":"pay-player-orphan-missing-row","kind":"player"}}' \
  -H "x-saffle-mock-confirm: ${MOCK_OK}" \
  -H "x-saffle-force-alert-fail: 1")"
assert_status "critere_B" "502" "$CODE" "confirm" "$OUTBOUND"

echo "8b) Orphelin réussi → 200 (alerte open en base)"
ORPHAN_TOKEN="tok_orphan_ok_$(date +%s)"
ORPHAN_REF="pay-player-orphan-ok-$(date +%s)"
read_result "$(post_ipn \
  "{\"token\":\"${ORPHAN_TOKEN}\",\"custom_data\":{\"reference\":\"${ORPHAN_REF}\",\"kind\":\"player\"}}" \
  -H "x-saffle-mock-confirm: ${MOCK_OK}")"
assert_status "orphan_ok" "200" "$CODE" "confirm" "$OUTBOUND"

if [[ "$WITH_DB" -eq 1 ]]; then
  if [[ -z "${PAYMENT_TOKEN:-}" || -z "${CLIENT_REF:-}" || -z "${AMOUNT:-}" ]]; then
    echo
    echo "SKIP 3/5/6 : définir PAYMENT_TOKEN, CLIENT_REF, AMOUNT (pending ou completed)."
  else
    MOCK_AMT="{\"status\":\"completed\",\"responseCode\":\"00\",\"responseText\":\"ok\",\"invoice\":{\"total_amount\":${AMOUNT}},\"customer\":null,\"customData\":null,\"outcome\":\"received\"}"

    echo "5) Facture confirmée, montant = payments.amount → 200"
    read_result "$(post_ipn \
      "{\"token\":\"${PAYMENT_TOKEN}\",\"custom_data\":{\"reference\":\"${CLIENT_REF}\"}}" \
      -H "x-saffle-mock-confirm: ${MOCK_AMT}")"
    assert_status "confirm_ok" "200" "$CODE" "confirm" "$OUTBOUND"

    echo "3) Rejeu → 200 idempotent, outbound=none"
    read_result "$(post_ipn \
      "{\"token\":\"${PAYMENT_TOKEN}\",\"custom_data\":{\"reference\":\"${CLIENT_REF}\"}}" \
      -H "x-saffle-mock-confirm: ${MOCK_AMT}")"
    assert_status "idempotent" "200" "$CODE" "none" "$OUTBOUND"

    if [[ -n "${OVERPAY_TOKEN:-}" && -n "${OVERPAY_REF:-}" && -n "${OVERPAY_AMOUNT:-}" ]]; then
      echo "6) Montant qui ferait dépasser le dû → 422"
      MOCK_OP="{\"status\":\"completed\",\"responseCode\":\"00\",\"responseText\":\"ok\",\"invoice\":{\"total_amount\":${OVERPAY_AMOUNT}},\"customer\":null,\"customData\":null,\"outcome\":\"received\"}"
      read_result "$(post_ipn \
        "{\"token\":\"${OVERPAY_TOKEN}\",\"custom_data\":{\"reference\":\"${OVERPAY_REF}\"}}" \
        -H "x-saffle-mock-confirm: ${MOCK_OP}")"
      assert_status "overpay" "422" "$CODE" "confirm" "$OUTBOUND"
    else
      echo "  SKIP overpay (OVERPAY_TOKEN / OVERPAY_REF / OVERPAY_AMOUNT)"
    fi
  fi
else
  echo
  echo "(Branches 3/5/6 : ./scripts/paydunya-ipn-replay.sh --with-db + fixtures — backlog T4.)"
fi

echo
echo "Résultat : $pass OK, $fail FAIL"
[[ "$fail" -eq 0 ]]
