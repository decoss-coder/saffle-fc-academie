import type { SupabaseClient } from "@supabase/supabase-js";

export type PaydunyaCheckoutKind = "player" | "committee";

function getAppUrl() {
  return process.env.EXPO_PUBLIC_APP_URL ?? "https://saffle-fc-academie.vercel.app";
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_amount: "Montant invalide (min. 100 FCFA, max. = reste dû).",
  invalid_due: "Cette cotisation n'est plus disponible pour paiement.",
  unauthorized: "Session expirée, reconnectez-vous.",
  paydunya_disabled: "Paiement en ligne momentanément indisponible.",
  paydunya_unknown: "Vérification en cours. Actualisez dans un instant.",
  prepare_failed: "Impossible d'initier le paiement. Réessayez.",
  paydunya_failed: "Paiement indisponible pour le moment.",
  attach_failed: "Impossible d'ouvrir le paiement. Réessayez.",
};

export async function initiatePaydunyaCheckout(
  supabase: SupabaseClient,
  params: {
    kind: PaydunyaCheckoutKind;
    dueId: string;
    amount: number;
    returnPath: string;
  },
): Promise<{ checkoutUrl?: string; error?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return { error: ERROR_MESSAGES.unauthorized };

  try {
    const response = await fetch(`${getAppUrl()}/api/mobile-paydunya-checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        kind: params.kind,
        due_id: params.dueId,
        amount: params.amount,
        return_path: params.returnPath,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.success) {
      return {
        error:
          ERROR_MESSAGES[json?.error] ??
          "Paiement indisponible pour le moment.",
      };
    }
    return { checkoutUrl: json.checkoutUrl as string };
  } catch {
    return { error: "Connexion impossible. Vérifiez votre réseau." };
  }
}
