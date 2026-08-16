import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  confirmPaydunyaInvoice,
  type ConfirmInvoiceResult,
} from "@/lib/paydunya/client";
import { grossAmountFromInvoice } from "@/lib/paydunya/amounts";
import {
  isValidPaydunyaToken,
  looksLikeOurClientReference,
} from "@/lib/paydunya/token";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyPlayerPaymentConfirmedAsSystem, notifyCommitteeMemberPaymentConfirmedAsSystem } from "@/lib/notifications/system";

export type PaymentKind = "player" | "committee";

export type LocalPaymentRow = {
  kind: PaymentKind;
  id: string;
  amount: number;
  status: string;
  client_reference: string | null;
  provider_token: string | null;
  player_id?: string | null;
  player_due_id?: string | null;
  committee_due_id?: string | null;
};

export type IpnDeps = {
  createAdmin: () => SupabaseClient | null;
  confirmInvoice: (token: string) => Promise<ConfirmInvoiceResult>;
  /** Force an error on the next local lookup (CRITÈRE A — tests locaux). */
  forceLookupError?: boolean;
  /** Force alert insert failure (CRITÈRE B — tests locaux). */
  forceAlertInsertFail?: boolean;
};

export type IpnHandleResult = {
  response: NextResponse;
  /** Whether an outbound PayDunya confirm was attempted. */
  outboundCalled: boolean;
};

type ParsedIpnBody = {
  token: string | null;
  reference: string | null;
  kind: string | null;
};

/**
 * Porte de test IPN (headers x-saffle-*).
 *
 * Toutes les conditions doivent être vraies ensemble — aucune ne suffit seule.
 * Si ALLOW_MOCK est true alors que l'env est production / mode live, on
 * journalise une erreur à chaque appel et on refuse le mock (jamais de
 * contournement silencieux de la re-vérification serveur).
 */
function mockAllowed(): boolean {
  const flagOn = process.env.PAYDUNYA_IPN_ALLOW_MOCK === "true";
  const nodeOk = process.env.NODE_ENV !== "production";
  const vercelOk = process.env.VERCEL_ENV !== "production";
  const modeOk = process.env.PAYDUNYA_MODE !== "live";

  if (flagOn && (!nodeOk || !vercelOk || !modeOk)) {
    console.error(
      "[paydunya/ipn] PAYDUNYA_IPN_ALLOW_MOCK=true is set but mocks are " +
        "REFUSED: NODE_ENV=%s VERCEL_ENV=%s PAYDUNYA_MODE=%s. " +
        "Remove the flag from this environment — it must never enable " +
        "x-saffle-mock-confirm (or force-*) outside local non-live dev.",
      process.env.NODE_ENV ?? "(unset)",
      process.env.VERCEL_ENV ?? "(unset)",
      process.env.PAYDUNYA_MODE ?? "(unset)",
    );
    return false;
  }

  return flagOn && nodeOk && vercelOk && modeOk;
}

function json(
  body: Record<string, unknown>,
  status: number,
  outboundCalled: boolean,
): IpnHandleResult {
  const headers: Record<string, string> = {};
  if (mockAllowed()) {
    headers["x-saffle-debug-outbound"] = outboundCalled ? "confirm" : "none";
  }
  return {
    response: NextResponse.json(body, { status, headers }),
    outboundCalled,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Extrait token + référence métier du body IPN.
 * Ne jamais faire confiance aux montants du body — uniquement lookup local.
 */
export function parseIpnBody(raw: unknown): ParsedIpnBody {
  const root = asRecord(raw) ?? {};
  const data = asRecord(root.data) ?? {};
  const invoice = asRecord(data.invoice) ?? asRecord(root.invoice) ?? {};
  const customData =
    asRecord(data.custom_data) ??
    asRecord(root.custom_data) ??
    asRecord(invoice.custom_data) ??
    {};

  const token =
    asString(root.token) ??
    asString(data.token) ??
    asString(invoice.token);

  const reference =
    asString(customData.reference) ??
    asString(root.client_reference) ??
    asString(root.reference);

  const kind = asString(customData.kind) ?? asString(root.kind);

  return { token, reference, kind };
}

function extractChannel(confirm: ConfirmInvoiceResult): string | null {
  const invoice = confirm.invoice;
  const customer = confirm.customer;
  for (const source of [invoice, customer]) {
    if (!source) continue;
    const candidate =
      asString(source.payment_method) ??
      asString(source.payment_channel) ??
      asString(source.channel) ??
      asString(source.mode);
    if (candidate) return candidate.slice(0, 64);
  }
  return null;
}

type LookupOutcome =
  | { ok: true; payment: LocalPaymentRow | null }
  | { ok: false; error: "lookup_error" };

async function lookupLocalPayment(
  admin: SupabaseClient,
  reference: string | null,
  token: string,
  forceError?: boolean,
): Promise<LookupOutcome> {
  if (forceError) {
    return { ok: false, error: "lookup_error" };
  }

  if (reference) {
    const byRefPlayer = await admin
      .from("payments")
      .select(
        "id, amount, status, client_reference, provider_token, player_id, player_due_id",
      )
      .eq("client_reference", reference)
      .maybeSingle();

    if (byRefPlayer.error) {
      return { ok: false, error: "lookup_error" };
    }
    if (byRefPlayer.data) {
      return {
        ok: true,
        payment: {
          kind: "player",
          id: String(byRefPlayer.data.id),
          amount: Number(byRefPlayer.data.amount),
          status: String(byRefPlayer.data.status),
          client_reference: byRefPlayer.data.client_reference,
          provider_token: byRefPlayer.data.provider_token,
          player_id: byRefPlayer.data.player_id,
          player_due_id: byRefPlayer.data.player_due_id,
        },
      };
    }

    const byRefCommittee = await admin
      .from("committee_due_payments")
      .select(
        "id, amount, status, client_reference, provider_token, committee_due_id",
      )
      .eq("client_reference", reference)
      .maybeSingle();

    if (byRefCommittee.error) {
      return { ok: false, error: "lookup_error" };
    }
    if (byRefCommittee.data) {
      return {
        ok: true,
        payment: {
          kind: "committee",
          id: String(byRefCommittee.data.id),
          amount: Number(byRefCommittee.data.amount),
          status: String(byRefCommittee.data.status),
          client_reference: byRefCommittee.data.client_reference,
          provider_token: byRefCommittee.data.provider_token,
          committee_due_id: byRefCommittee.data.committee_due_id,
        },
      };
    }
  }

  const byTokenPlayer = await admin
    .from("payments")
    .select(
      "id, amount, status, client_reference, provider_token, player_id, player_due_id",
    )
    .eq("provider_token", token)
    .maybeSingle();

  if (byTokenPlayer.error) {
    return { ok: false, error: "lookup_error" };
  }
  if (byTokenPlayer.data) {
    return {
      ok: true,
      payment: {
        kind: "player",
        id: String(byTokenPlayer.data.id),
        amount: Number(byTokenPlayer.data.amount),
        status: String(byTokenPlayer.data.status),
        client_reference: byTokenPlayer.data.client_reference,
        provider_token: byTokenPlayer.data.provider_token,
        player_id: byTokenPlayer.data.player_id,
        player_due_id: byTokenPlayer.data.player_due_id,
      },
    };
  }

  const byTokenCommittee = await admin
    .from("committee_due_payments")
    .select(
      "id, amount, status, client_reference, provider_token, committee_due_id",
    )
    .eq("provider_token", token)
    .maybeSingle();

  if (byTokenCommittee.error) {
    return { ok: false, error: "lookup_error" };
  }
  if (byTokenCommittee.data) {
    return {
      ok: true,
      payment: {
        kind: "committee",
        id: String(byTokenCommittee.data.id),
        amount: Number(byTokenCommittee.data.amount),
        status: String(byTokenCommittee.data.status),
        client_reference: byTokenCommittee.data.client_reference,
        provider_token: byTokenCommittee.data.provider_token,
        committee_due_id: byTokenCommittee.data.committee_due_id,
      },
    };
  }

  return { ok: true, payment: null };
}

async function markProviderFailed(
  admin: SupabaseClient,
  payment: LocalPaymentRow,
  remoteStatus: string,
): Promise<void> {
  // committee_due_payments n'accepte que pending|completed|cancelled (pas failed).
  const status =
    remoteStatus === "cancelled" ||
    remoteStatus === "canceled" ||
    payment.kind === "committee"
      ? "cancelled"
      : "failed";
  if (payment.kind === "player") {
    await admin
      .from("payments")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", payment.id)
      .eq("status", "pending");
    return;
  }
  await admin
    .from("committee_due_payments")
    .update({ status })
    .eq("id", payment.id)
    .eq("status", "pending");
}

async function writeAmountMismatchAudit(
  admin: SupabaseClient,
  payment: LocalPaymentRow,
  invoiceAmount: number | null,
): Promise<void> {
  if (payment.kind !== "player") return;
  await admin.from("payment_audit_logs").insert({
    payment_id: payment.id,
    user_id: null,
    action: "confirm_rejected_amount_mismatch",
    new_values: {
      invoice_total_amount: invoiceAmount,
      payment_amount: payment.amount,
      source: "paydunya_ipn",
    },
  });
}

/**
 * Compare le montant brut PayDunya (`invoice.total_amount`) au montant
 * DE CE PAIEMENT (`payments.amount` / `committee_due_payments.amount`),
 * jamais au total de la cotisation (`*_dues.amount_due`).
 *
 * Les acomptes sont autorisés : une facture de 10 000 pour une cotisation
 * de 25 000 est légitime. La garde anti-trop-perçu (somme des paid + ce
 * paiement ≤ amount_due) est appliquée ensuite dans la RPC système.
 */
function amountsMatchThisPayment(
  invoiceGross: number,
  paymentAmount: number,
): boolean {
  return Math.round(invoiceGross) === Math.round(paymentAmount);
}

async function confirmLocalPayment(
  admin: SupabaseClient,
  payment: LocalPaymentRow,
  invoiceGross: number,
  channel: string | null,
  token: string,
): Promise<
  | {
      ok: true;
      already: boolean;
      remaining: number | null;
      amount: number | null;
      playerId: string | null;
      memberPhone: string | null;
    }
  | { ok: false; code: string }
> {
  const rpc =
    payment.kind === "player"
      ? "confirm_payment_from_provider"
      : "confirm_committee_payment_from_provider";

  const { data, error } = await admin.rpc(rpc, {
    p_payment_id: payment.id,
    p_amount: invoiceGross,
    p_channel: channel,
    p_provider_token: token,
  });

  if (error) {
    const message = error.message ?? "";
    if (message.includes("amount_exceeds_due")) {
      return { ok: false, code: "amount_exceeds_due" };
    }
    if (message.includes("amount_mismatch")) {
      return { ok: false, code: "amount_mismatch" };
    }
    if (message.includes("invalid_status")) {
      return { ok: false, code: "invalid_status" };
    }
    return { ok: false, code: "confirm_failed" };
  }

  const row = asRecord(data);
  const remainingRaw = row?.remaining;
  const amountRaw = row?.amount;
  const playerRaw = row?.player_id;
  const memberPhoneRaw = row?.member_phone;
  return {
    ok: true,
    already: Boolean(row?.already_confirmed),
    remaining:
      typeof remainingRaw === "number"
        ? remainingRaw
        : remainingRaw != null
          ? Number(remainingRaw)
          : null,
    amount:
      typeof amountRaw === "number"
        ? amountRaw
        : amountRaw != null
          ? Number(amountRaw)
          : null,
    playerId: typeof playerRaw === "string" ? playerRaw : payment.player_id ?? null,
    memberPhone: typeof memberPhoneRaw === "string" ? memberPhoneRaw : null,
  };
}

async function insertOrphanAlert(
  admin: SupabaseClient,
  params: {
    token: string;
    reference: string | null;
    amount: number | null;
    kind: string | null;
    forceFail?: boolean;
  },
): Promise<{ ok: true } | { ok: false }> {
  if (params.forceFail) {
    return { ok: false };
  }

  const { error } = await admin.from("payment_reconciliation_alerts").insert({
    provider: "paydunya",
    provider_token: params.token,
    client_reference: params.reference,
    amount: params.amount,
    currency: "XOF",
    kind: params.kind,
    payload_summary: {
      source: "paydunya_ipn_orphan",
      received_at: new Date().toISOString(),
    },
    status: "open",
  });

  if (error) {
    return { ok: false };
  }
  return { ok: true };
}

export function defaultIpnDeps(): IpnDeps {
  return {
    createAdmin: createAdminClient,
    confirmInvoice: confirmPaydunyaInvoice,
  };
}

/**
 * Construit les deps IPN à partir de la requête HTTP.
 * Mock / force-fail : uniquement si `mockAllowed()` (conjonction stricte —
 * voir ADR-0021 §8). Les en-têtes force-* passent par le même verrou.
 */
export function ipnDepsFromRequest(request: Request): IpnDeps {
  const deps = defaultIpnDeps();
  if (!mockAllowed()) {
    return deps;
  }

  const forceLookupError =
    request.headers.get("x-saffle-force-lookup-error") === "1";
  const forceAlertInsertFail =
    request.headers.get("x-saffle-force-alert-fail") === "1";
  const mockRaw = request.headers.get("x-saffle-mock-confirm");

  let confirmInvoice = deps.confirmInvoice;
  if (mockRaw) {
    confirmInvoice = async (): Promise<ConfirmInvoiceResult> => {
      try {
        const parsed = JSON.parse(mockRaw) as ConfirmInvoiceResult;
        return parsed;
      } catch {
        return {
          status: "unknown",
          responseCode: null,
          responseText: "invalid_mock_confirm",
          invoice: null,
          customer: null,
          customData: null,
          outcome: "unknown",
        };
      }
    };
  }

  return {
    ...deps,
    confirmInvoice,
    forceLookupError,
    forceAlertInsertFail,
  };
}

export async function handlePaydunyaIpn(
  rawBody: unknown,
  deps: IpnDeps = defaultIpnDeps(),
): Promise<IpnHandleResult> {
  const { token, reference, kind } = parseIpnBody(rawBody);

  if (!token || !isValidPaydunyaToken(token)) {
    return json(
      { error: "invalid_token", detail: "Token absent ou de forme invalide." },
      400,
      false,
    );
  }

  const tokenTrimmed = token.trim();
  const admin = deps.createAdmin();
  if (!admin) {
    return json(
      { error: "server_misconfigured", detail: "Client admin indisponible." },
      503,
      false,
    );
  }

  const lookup = await lookupLocalPayment(
    admin,
    reference,
    tokenTrimmed,
    deps.forceLookupError,
  );

  if (!lookup.ok) {
    // CRITÈRE A — erreur technique ≠ absence : jamais 404 ni 200 orphelin.
    return json(
      {
        error: "lookup_unavailable",
        detail: "Lookup paiement indisponible, réessayer.",
      },
      503,
      false,
    );
  }

  const payment = lookup.payment;

  if (payment?.status === "completed") {
    return json({ status: "ok", message: "already_confirmed" }, 200, false);
  }

  // Statuts terminaux : acquitter sans outbound (évite retries infinis).
  if (payment && payment.status !== "pending") {
    return json(
      { status: "ok", message: "ignored_terminal_status" },
      200,
      false,
    );
  }

  if (payment) {
    const confirm = await deps.confirmInvoice(tokenTrimmed);
    const outboundCalled = true;

    if (confirm.outcome === "unknown" || confirm.status === "unknown") {
      return json(
        {
          error: "verification_unavailable",
          detail: "Vérification PayDunya indisponible, réessayer.",
        },
        502,
        outboundCalled,
      );
    }

    const remote = confirm.status.toLowerCase();

    if (remote === "completed") {
      const invoiceGross = grossAmountFromInvoice(confirm.invoice);

      // Comparer invoice.total_amount AU MONTANT DE CE PAIEMENT, pas au dû.
      if (
        invoiceGross === null ||
        !amountsMatchThisPayment(invoiceGross, payment.amount)
      ) {
        await writeAmountMismatchAudit(admin, payment, invoiceGross);
        return json(
          {
            error: "amount_mismatch",
            detail:
              "Montant facture ≠ montant de ce paiement (acomptes : comparer à payments.amount, pas au total cotisation).",
          },
          422,
          outboundCalled,
        );
      }

      const channel = extractChannel(confirm);
      const result = await confirmLocalPayment(
        admin,
        payment,
        invoiceGross,
        channel,
        tokenTrimmed,
      );

      if (!result.ok) {
        if (result.code === "amount_exceeds_due") {
          return json(
            {
              error: "amount_exceeds_due",
              detail:
                "Confirmation refusée : ce paiement ferait dépasser le dû. Aucune imputation.",
            },
            422,
            outboundCalled,
          );
        }
        if (result.code === "amount_mismatch") {
          await writeAmountMismatchAudit(admin, payment, invoiceGross);
          return json(
            { error: "amount_mismatch" },
            422,
            outboundCalled,
          );
        }
        return json(
          { error: "confirm_failed", detail: result.code },
          502,
          outboundCalled,
        );
      }

      // T5 / T7 — une seule notif à la 1ʳᵉ transition (rejeu : already → skip).
      if (!result.already) {
        if (payment.kind === "player" && result.playerId) {
          let dueLabel: string | null = null;
          if (payment.player_due_id) {
            const { data: due } = await admin
              .from("player_dues")
              .select("label")
              .eq("id", payment.player_due_id)
              .maybeSingle();
            dueLabel = due?.label ?? null;
          }

          const notified = await notifyPlayerPaymentConfirmedAsSystem(admin, {
            playerId: result.playerId,
            amount: result.amount ?? payment.amount,
            dueLabel,
            remaining: result.remaining,
          });
          if (!notified.ok) {
            console.error(
              "[paydunya/ipn] notification failed after confirm",
              notified.error,
              { paymentId: payment.id },
            );
          }
        }

        if (payment.kind === "committee" && result.memberPhone) {
          let dueLabel: string | null = null;
          if (payment.committee_due_id) {
            const { data: due } = await admin
              .from("committee_dues")
              .select("label")
              .eq("id", payment.committee_due_id)
              .maybeSingle();
            dueLabel = due?.label ?? null;
          }

          const { data: registry } = await admin
            .from("phone_registry")
            .select("linked_user_id")
            .eq("phone_normalized", result.memberPhone)
            .maybeSingle();

          if (registry?.linked_user_id) {
            const notified = await notifyCommitteeMemberPaymentConfirmedAsSystem(
              admin,
              {
                userId: registry.linked_user_id,
                amount: result.amount ?? payment.amount,
                dueLabel,
                remaining: result.remaining,
              },
            );
            if (!notified.ok) {
              console.error(
                "[paydunya/ipn] committee notification failed",
                notified.error,
                { paymentId: payment.id },
              );
            }
          }
        }
      }

      return json({ status: "ok" }, 200, outboundCalled);
    }

    if (
      (remote === "cancelled" ||
        remote === "canceled" ||
        remote === "failed") &&
      payment.status === "pending"
    ) {
      await markProviderFailed(admin, payment, remote);
    }

    return json({ status: "ok" }, 200, outboundCalled);
  }

  // Aucun paiement local.
  // Sans préfixe métier connu → 404 abus, aucun appel sortant
  // (pas de « signal d'encaissement » à investiguer côté orphelin).
  if (!looksLikeOurClientReference(reference)) {
    return json(
      { error: "not_found", detail: "Paiement inconnu." },
      404,
      false,
    );
  }

  // Référence à nous mais ligne absente → orphelin potentiel : un confirm outbound.
  const confirm = await deps.confirmInvoice(tokenTrimmed);
  const outboundCalled = true;

  if (confirm.outcome === "unknown" || confirm.status === "unknown") {
    return json(
      {
        error: "verification_unavailable",
        detail: "Vérification PayDunya indisponible, réessayer.",
      },
      502,
      outboundCalled,
    );
  }

  if (confirm.status.toLowerCase() !== "completed") {
    return json(
      { error: "not_found", detail: "Aucun encaissement confirmé." },
      404,
      outboundCalled,
    );
  }

  const invoiceGross = grossAmountFromInvoice(confirm.invoice);
  const alertKind =
    kind ??
    (asString(confirm.customData?.kind) ?? null);

  const alert = await insertOrphanAlert(admin, {
    token: tokenTrimmed,
    reference,
    amount: invoiceGross,
    kind: alertKind,
    forceFail: deps.forceAlertInsertFail,
  });

  // CRITÈRE B — 200 orphelin uniquement après écriture durable de l'alerte.
  if (!alert.ok) {
    return json(
      {
        error: "alert_persist_failed",
        detail: "Impossible de journaliser l'encaissement orphelin.",
      },
      502,
      outboundCalled,
    );
  }

  return json({ status: "ok", message: "orphan_alerted" }, 200, outboundCalled);
}
