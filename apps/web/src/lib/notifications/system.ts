import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Même fan-out que `notifyPlayerStakeholders` (RPC `create_player_notifications`),
 * mais avec un client admin — utilisable depuis l'IPN (pas de cookie session).
 *
 * Ne pas remplacer les server actions web : la confirm manuelle continue via
 * `apps/web/src/lib/notifications/actions.ts`.
 */
export async function notifyPlayerPaymentConfirmedAsSystem(
  admin: SupabaseClient,
  params: {
    playerId: string;
    amount: number;
    dueLabel?: string | null;
    remaining?: number | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const amountLabel = Number(params.amount).toLocaleString("fr-CI");
  const labelPart = params.dueLabel?.trim()
    ? ` pour « ${params.dueLabel.trim()} »`
    : "";

  let remainingPart = "";
  if (params.remaining != null && Number.isFinite(params.remaining)) {
    const remaining = Math.max(0, Math.round(Number(params.remaining)));
    remainingPart =
      remaining > 0
        ? ` Reste à payer : ${remaining.toLocaleString("fr-CI")} FCFA.`
        : " Cotisation soldée.";
  }

  const { error } = await admin.rpc("create_player_notifications", {
    p_player_id: params.playerId,
    p_type: "general",
    p_title: "Paiement confirmé",
    p_body: `Votre paiement de ${amountLabel} FCFA${labelPart} a été confirmé.${remainingPart}`,
    p_link: "/dashboard/parent/paiements",
    p_exclude_user_id: null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function notifyCommitteeMemberPaymentConfirmedAsSystem(
  admin: SupabaseClient,
  params: {
    userId: string;
    amount: number;
    dueLabel?: string | null;
    remaining?: number | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const amountLabel = Number(params.amount).toLocaleString("fr-CI");
  const labelPart = params.dueLabel?.trim()
    ? ` pour « ${params.dueLabel.trim()} »`
    : "";

  let remainingPart = "";
  if (params.remaining != null && Number.isFinite(params.remaining)) {
    const remaining = Math.max(0, Math.round(Number(params.remaining)));
    remainingPart =
      remaining > 0
        ? ` Reste à payer : ${remaining.toLocaleString("fr-CI")} FCFA.`
        : " Cotisation soldée.";
  }

  const { error } = await admin.from("notifications").insert({
    user_id: params.userId,
    type: "general",
    title: "Paiement confirmé",
    body: `Votre paiement de ${amountLabel} FCFA${labelPart} a été confirmé.${remainingPart}`,
    link: "/dashboard/comite/mes-cotisations",
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
