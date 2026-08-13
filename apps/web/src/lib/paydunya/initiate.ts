import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createPaydunyaInvoice,
  getPaydunyaIpnUrl,
} from "@/lib/paydunya/client";
import { getAppBaseUrl } from "@/lib/urls";

export type InitiatePaydunyaResult =
  | { ok: true; checkoutUrl: string; paymentId: string }
  | {
      ok: false;
      error:
        | "prepare_failed"
        | "paydunya_failed"
        | "paydunya_unknown"
        | "attach_failed";
      paymentId?: string;
    };

function buildReturnUrls(returnPath: string): {
  returnUrl: string;
  cancelUrl: string;
} {
  const trimmed = returnPath.trim();
  // Mobile deep link : "parent-paiements" (sans slash) → safflefc://…
  if (trimmed && !trimmed.startsWith("/")) {
    const base = `safflefc://${trimmed.replace(/^\/+/, "")}`;
    return {
      returnUrl: `${base}?paydunya=success`,
      cancelUrl: `${base}?paydunya=cancel`,
    };
  }
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const baseUrl = getAppBaseUrl();
  return {
    returnUrl: `${baseUrl}${path}?paydunya=success`,
    cancelUrl: `${baseUrl}${path}?paydunya=cancel`,
  };
}

function buildPlayerReference(dueId: string): string {
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return `pay-player-${dueId}-${Date.now()}-${rand}`;
}

function buildCommitteeReference(dueId: string): string {
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return `pay-committee-${dueId}-${Date.now()}-${rand}`;
}

/**
 * Séquence obligatoire : prepare → create facture → attach.
 * Ne redirige pas : l'appelant décide (redirect web / JSON mobile).
 */
export async function initiatePlayerPaydunyaCheckout(params: {
  supabase: SupabaseClient;
  dueId: string;
  amount: number;
  dueLabel: string;
  returnPath: string;
}): Promise<InitiatePaydunyaResult> {
  const clientReference = buildPlayerReference(params.dueId);
  const urls = buildReturnUrls(params.returnPath);

  const { data: paymentId, error: prepareError } = await params.supabase.rpc(
    "prepare_paydunya_payment",
    {
      p_due_id: params.dueId,
      p_amount: params.amount,
      p_client_reference: clientReference,
    },
  );

  if (prepareError || !paymentId) {
    return { ok: false, error: "prepare_failed" };
  }

  const paymentIdStr = String(paymentId);

  const invoice = await createPaydunyaInvoice({
    amount: params.amount,
    description: params.dueLabel || "Cotisation",
    clientReference,
    customData: {
      kind: "player",
      due_id: params.dueId,
      payment_id: paymentIdStr,
    },
    callbackUrl: getPaydunyaIpnUrl(),
    returnUrl: urls.returnUrl,
    cancelUrl: urls.cancelUrl,
  });

  if (!invoice.success) {
    if (invoice.outcome === "unknown") {
      return {
        ok: false,
        error: "paydunya_unknown",
        paymentId: paymentIdStr,
      };
    }

    await params.supabase.rpc("fail_pending_paydunya_payment", {
      p_payment_id: paymentIdStr,
      p_reason: invoice.error,
    });

    return {
      ok: false,
      error: "paydunya_failed",
      paymentId: paymentIdStr,
    };
  }

  const { error: attachError } = await params.supabase.rpc(
    "attach_paydunya_checkout",
    {
      p_payment_id: paymentIdStr,
      p_provider_token: invoice.token,
      p_checkout_url: invoice.invoiceUrl,
    },
  );

  if (attachError) {
    return {
      ok: false,
      error: "attach_failed",
      paymentId: paymentIdStr,
    };
  }

  return {
    ok: true,
    checkoutUrl: invoice.invoiceUrl,
    paymentId: paymentIdStr,
  };
}

export async function initiateCommitteePaydunyaCheckout(params: {
  supabase: SupabaseClient;
  dueId: string;
  amount: number;
  dueLabel: string;
  returnPath: string;
}): Promise<InitiatePaydunyaResult> {
  const clientReference = buildCommitteeReference(params.dueId);
  const urls = buildReturnUrls(params.returnPath);

  const { data: paymentId, error: prepareError } = await params.supabase.rpc(
    "prepare_committee_paydunya_payment",
    {
      p_due_id: params.dueId,
      p_amount: params.amount,
      p_client_reference: clientReference,
    },
  );

  if (prepareError || !paymentId) {
    return { ok: false, error: "prepare_failed" };
  }

  const paymentIdStr = String(paymentId);

  const invoice = await createPaydunyaInvoice({
    amount: params.amount,
    description: params.dueLabel || "Cotisation comité",
    clientReference,
    customData: {
      kind: "committee",
      due_id: params.dueId,
      payment_id: paymentIdStr,
    },
    callbackUrl: getPaydunyaIpnUrl(),
    returnUrl: urls.returnUrl,
    cancelUrl: urls.cancelUrl,
  });

  if (!invoice.success) {
    if (invoice.outcome === "unknown") {
      return {
        ok: false,
        error: "paydunya_unknown",
        paymentId: paymentIdStr,
      };
    }

    await params.supabase
      .from("committee_due_payments")
      .update({ status: "cancelled" })
      .eq("id", paymentIdStr)
      .eq("status", "pending");

    return {
      ok: false,
      error: "paydunya_failed",
      paymentId: paymentIdStr,
    };
  }

  const { error: attachError } = await params.supabase.rpc(
    "attach_committee_paydunya_checkout",
    {
      p_payment_id: paymentIdStr,
      p_provider_token: invoice.token,
      p_checkout_url: invoice.invoiceUrl,
    },
  );

  if (attachError) {
    return {
      ok: false,
      error: "attach_failed",
      paymentId: paymentIdStr,
    };
  }

  return {
    ok: true,
    checkoutUrl: invoice.invoiceUrl,
    paymentId: paymentIdStr,
  };
}
