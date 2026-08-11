import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createPaydunyaInvoice,
  getPaydunyaIpnUrl,
} from "@/lib/paydunya/client";
import { getAppBaseUrl } from "@/lib/urls";

export type InitiatePlayerPaydunyaParams = {
  supabase: SupabaseClient;
  dueId: string;
  amount: number;
  dueLabel: string;
  returnPath: string;
};

export type InitiatePlayerPaydunyaResult =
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

function buildClientReference(dueId: string): string {
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return `pay-player-${dueId}-${Date.now()}-${rand}`;
}

/**
 * Séquence obligatoire : prepare → create facture → attach.
 * Ne redirige pas : l'appelant décide (redirect web / JSON mobile).
 */
export async function initiatePlayerPaydunyaCheckout(
  params: InitiatePlayerPaydunyaParams,
): Promise<InitiatePlayerPaydunyaResult> {
  const returnPath = params.returnPath.startsWith("/")
    ? params.returnPath
    : `/${params.returnPath}`;
  const clientReference = buildClientReference(params.dueId);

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
  const baseUrl = getAppBaseUrl();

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
    returnUrl: `${baseUrl}${returnPath}?paydunya=success`,
    cancelUrl: `${baseUrl}${returnPath}?paydunya=cancel`,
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
