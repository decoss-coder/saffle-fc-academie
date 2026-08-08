// Miroir de apps/web/src/lib/documents/constants.ts + dashboard/documents/page.tsx
import type { SupabaseClient } from "@supabase/supabase-js";

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  certificat_medical: "Certificat médical",
  autorisation_parentale: "Autorisation parentale",
  certificat_naissance: "Certificat de naissance",
  piece_identite: "Pièce d'identité",
  photo_identite: "Photo d'identité",
  autre: "Autre",
};

export const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  approved: "Approuvé",
  rejected: "Rejeté",
  expired: "Expiré",
};

export function documentStatusVariant(status: string): "good" | "warn" | "bad" | "neutral" {
  if (status === "approved") return "good";
  if (status === "rejected" || status === "expired") return "bad";
  return "warn";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export type PlayerDocumentRow = {
  id: string;
  player_id: string;
  document_type: string;
  file_name: string;
  file_path: string;
  file_size: number;
  status: string;
  admin_note: string | null;
  created_at: string;
  playerName: string;
  matricule: string;
  team: string | null;
};

export async function fetchClubDocuments(
  supabase: SupabaseClient,
  pendingOnly: boolean,
): Promise<PlayerDocumentRow[]> {
  let query = supabase
    .from("player_documents")
    .select(
      "id, player_id, document_type, file_name, file_path, file_size, status, admin_note, created_at, players(first_name, last_name, matricule, team)",
    )
    .order("created_at", { ascending: false });
  if (pendingOnly) query = query.eq("status", "pending");

  const { data } = await query;
  return (data ?? []).map((d: any) => {
    const player = Array.isArray(d.players) ? d.players[0] : d.players;
    return {
      id: d.id,
      player_id: d.player_id,
      document_type: d.document_type,
      file_name: d.file_name,
      file_path: d.file_path,
      file_size: d.file_size,
      status: d.status,
      admin_note: d.admin_note,
      created_at: d.created_at,
      playerName: player ? `${player.first_name} ${player.last_name}` : "Joueur",
      matricule: player?.matricule ?? "",
      team: player?.team ?? null,
    };
  });
}

export async function fetchDocumentsForPlayers(
  supabase: SupabaseClient,
  playerIds: string[],
): Promise<PlayerDocumentRow[]> {
  if (!playerIds.length) return [];
  const { data } = await supabase
    .from("player_documents")
    .select(
      "id, player_id, document_type, file_name, file_path, file_size, status, admin_note, created_at, players(first_name, last_name, matricule, team)",
    )
    .in("player_id", playerIds)
    .order("created_at", { ascending: false });

  return (data ?? []).map((d: any) => {
    const player = Array.isArray(d.players) ? d.players[0] : d.players;
    return {
      id: d.id,
      player_id: d.player_id,
      document_type: d.document_type,
      file_name: d.file_name,
      file_path: d.file_path,
      file_size: d.file_size,
      status: d.status,
      admin_note: d.admin_note,
      created_at: d.created_at,
      playerName: player ? `${player.first_name} ${player.last_name}` : "Joueur",
      matricule: player?.matricule ?? "",
      team: player?.team ?? null,
    };
  });
}

export async function reviewPlayerDocument(
  supabase: SupabaseClient,
  documentId: string,
  playerId: string,
  status: "approved" | "rejected",
  adminNote: string,
  reviewerId: string,
) {
  return supabase
    .from("player_documents")
    .update({
      status,
      admin_note: adminNote || null,
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", documentId)
    .eq("player_id", playerId);
}

export async function getDocumentSignedUrl(supabase: SupabaseClient, filePath: string) {
  const { data } = await supabase.storage.from("player-documents").createSignedUrl(filePath, 3600);
  return data?.signedUrl ?? null;
}
