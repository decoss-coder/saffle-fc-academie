// Miroir de apps/web/src/app/dashboard/club/page.tsx (hub — 9 compteurs live)
import type { SupabaseClient } from "@supabase/supabase-js";

export type ClubModule = {
  key: string;
  label: string;
  count: number;
};

async function count(supabase: SupabaseClient, table: string, build: (q: any) => any): Promise<number> {
  const base = supabase.from(table).select("*", { count: "exact", head: true });
  const { count } = await build(base);
  return count ?? 0;
}

export async function fetchClubModules(supabase: SupabaseClient): Promise<ClubModule[]> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
  const certLimit = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [
    planning,
    equipement,
    discipline,
    medical,
    matchs,
    interessement,
    logistique,
    aides,
    transport,
  ] = await Promise.all([
    count(supabase, "training_schedules", (q) => q.eq("is_active", true)),
    count(supabase, "equipment_inventory", (q) => q.eq("status", "loaned")),
    count(supabase, "players", (q) => q.eq("is_archived", false).neq("discipline_status", "active")),
    count(supabase, "players", (q) =>
      q.eq("is_archived", false).not("medical_cert_expires_at", "is", null).lte("medical_cert_expires_at", certLimit),
    ),
    count(supabase, "club_matches", (q) => q.gte("match_date", monthStart).lt("match_date", monthEnd)),
    count(supabase, "profit_sharing_pools", (q) => q.neq("status", "closed")),
    count(supabase, "logistics_tasks", (q) => q.neq("status", "done")),
    count(supabase, "welfare_requests", (q) => q.in("status", ["pending", "reviewing"])),
    count(supabase, "transport_requests", (q) => q.eq("status", "pending")),
  ]);

  return [
    { key: "planning", label: "Planning", count: planning },
    { key: "equipement", label: "Équipement", count: equipement },
    { key: "discipline", label: "Discipline", count: discipline },
    { key: "medical", label: "Médical", count: medical },
    { key: "matchs", label: "Matchs & primes", count: matchs },
    { key: "interessement", label: "Intéressement", count: interessement },
    { key: "logistique", label: "Logistique", count: logistique },
    { key: "aides", label: "Aides sociales", count: aides },
    { key: "transport", label: "Transport", count: transport },
  ];
}
