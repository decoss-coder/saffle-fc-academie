// Miroir simplifié de apps/web/src/app/dashboard/paiements/page.tsx
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BadgeVariant } from "./theme";

export function formatFcfa(amount: number) {
  return new Intl.NumberFormat("fr-CI", {
    style: "currency",
    currency: "XOF",
    maximumFractionDigits: 0,
  }).format(amount);
}

export const DUE_STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  partial: "Partiel",
  paid: "Payé",
  overdue: "En retard",
  cancelled: "Annulé",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  paydunya: "PayDunya",
  wave: "Wave",
  cash: "Espèces",
  bank_transfer: "Virement",
  other: "Autre",
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  completed: "Confirmé",
  failed: "Échoué",
  cancelled: "Annulé",
  refunded: "Remboursé",
};

export const MIN_PAYMENT_FCFA = 100;

export function dueStatusVariant(status: string): BadgeVariant {
  if (status === "paid") return "good";
  if (status === "overdue") return "bad";
  if (status === "cancelled") return "neutral";
  return "warn";
}

export function paymentStatusVariant(status: string): BadgeVariant {
  if (status === "completed") return "good";
  if (status === "failed") return "bad";
  if (status === "cancelled" || status === "refunded") return "neutral";
  return "warn";
}

export type DueRow = {
  id: string;
  player_id: string;
  label: string;
  amount_due: number;
  remaining_amount: number;
  status: string;
  due_date: string | null;
  playerName: string;
  matricule: string;
};

export type PendingWavePayment = {
  id: string;
  amount: number;
  payment_method: string;
  wave_checkout_url: string | null;
  playerName: string;
  dueLabel: string;
};

export async function fetchOpenDues(supabase: SupabaseClient): Promise<DueRow[]> {
  const { data } = await supabase
    .from("player_dues")
    .select(
      "id, player_id, label, amount_due, amount_paid, remaining_amount, status, due_date, players(first_name, last_name, matricule)",
    )
    .in("status", ["pending", "partial", "overdue"])
    .order("created_at", { ascending: false });

  return (data ?? []).map((due: any) => {
    const player = Array.isArray(due.players) ? due.players[0] : due.players;
    return {
      id: due.id,
      player_id: due.player_id,
      label: due.label,
      amount_due: Number(due.amount_due),
      remaining_amount: Number(due.remaining_amount),
      status: due.status,
      due_date: due.due_date,
      playerName: player ? `${player.last_name} ${player.first_name}` : "Joueur inconnu",
      matricule: player?.matricule ?? "",
    };
  });
}

export async function fetchPendingWavePayments(supabase: SupabaseClient): Promise<PendingWavePayment[]> {
  const { data } = await supabase
    .from("payments")
    .select(
      "id, amount, payment_method, wave_checkout_url, players(first_name, last_name), player_dues(label)",
    )
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  return (data ?? []).map((p: any) => {
    const player = Array.isArray(p.players) ? p.players[0] : p.players;
    const due = Array.isArray(p.player_dues) ? p.player_dues[0] : p.player_dues;
    return {
      id: p.id,
      amount: Number(p.amount),
      payment_method: p.payment_method,
      wave_checkout_url: p.wave_checkout_url,
      playerName: player ? `${player.last_name} ${player.first_name}` : "Joueur",
      dueLabel: due?.label ?? "Cotisation",
    };
  });
}

export async function confirmPayment(supabase: SupabaseClient, paymentId: string) {
  return supabase.rpc("confirm_payment", { p_payment_id: paymentId });
}

export type PaymentHistoryRow = {
  id: string;
  amount: number;
  status: string;
  payment_method: string;
  created_at: string;
  receipt_number: string | null;
};

/** Cotisations ouvertes pour une liste de joueurs précise (portail famille). */
export async function fetchDuesForPlayers(
  supabase: SupabaseClient,
  playerIds: string[],
): Promise<DueRow[]> {
  if (!playerIds.length) return [];
  const { data } = await supabase
    .from("player_dues")
    .select(
      "id, player_id, label, amount_due, amount_paid, remaining_amount, status, due_date, players(first_name, last_name, matricule)",
    )
    .in("player_id", playerIds)
    .in("status", ["pending", "partial", "overdue"])
    .order("due_date", { ascending: true });

  return (data ?? []).map((due: any) => {
    const player = Array.isArray(due.players) ? due.players[0] : due.players;
    return {
      id: due.id,
      player_id: due.player_id,
      label: due.label,
      amount_due: Number(due.amount_due),
      remaining_amount: Number(due.remaining_amount),
      status: due.status,
      due_date: due.due_date,
      playerName: player ? `${player.last_name} ${player.first_name}` : "Joueur",
      matricule: player?.matricule ?? "",
    };
  });
}

/** Historique des paiements pour une liste de joueurs précise (portail famille). */
export async function fetchPaymentHistoryForPlayers(
  supabase: SupabaseClient,
  playerIds: string[],
  limit = 20,
): Promise<PaymentHistoryRow[]> {
  if (!playerIds.length) return [];
  const { data } = await supabase
    .from("payments")
    .select("id, amount, status, payment_method, created_at, receipt_number")
    .in("player_id", playerIds)
    .order("created_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((p: any) => ({
    id: p.id,
    amount: Number(p.amount),
    status: p.status,
    payment_method: p.payment_method,
    created_at: p.created_at,
    receipt_number: p.receipt_number,
  }));
}
