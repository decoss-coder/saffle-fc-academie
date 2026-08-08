// Client du pont /api/mobile-wave-checkout (apps/web) — voir ce fichier pour le détail
// de la validation côté serveur (RLS scopée au token, createWaveCheckout, RPC).
import type { SupabaseClient } from "@supabase/supabase-js";

export type WaveCheckoutKind = "player" | "committee";

function getAppUrl() {
  return process.env.EXPO_PUBLIC_APP_URL ?? "https://saffle-fc-academie.vercel.app";
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_amount: "Montant invalide.",
  invalid_due: "Cette cotisation n'est plus disponible pour paiement.",
  unauthorized: "Session expirée, reconnectez-vous.",
  wave_unavailable: "Wave est momentanément indisponible. Réessayez.",
  payment_init_failed: "Impossible d'initier le paiement. Réessayez.",
};

export async function initiateWaveCheckout(
  supabase: SupabaseClient,
  params: { kind: WaveCheckoutKind; dueId: string; amount: number; returnPath: string },
): Promise<{ checkoutUrl?: string; error?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return { error: ERROR_MESSAGES.unauthorized };

  try {
    const response = await fetch(`${getAppUrl()}/api/mobile-wave-checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        kind: params.kind,
        due_id: params.dueId,
        amount: params.amount,
        return_path: params.returnPath,
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.success) {
      return { error: ERROR_MESSAGES[json?.error] ?? "Paiement Wave indisponible pour le moment." };
    }
    return { checkoutUrl: json.checkoutUrl as string };
  } catch {
    return { error: "Connexion impossible. Vérifiez votre réseau." };
  }
}
