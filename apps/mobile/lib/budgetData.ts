// Miroir de apps/web/src/lib/budget/constants.ts + dashboard/budget/page.tsx
import type { SupabaseClient } from "@supabase/supabase-js";

export const BUDGET_STATUS_LABELS: Record<string, string> = {
  draft: "Brouillon",
  submitted: "Soumis au bureau",
  approved: "Approuvé (SG + Président + TG)",
  active: "En exécution",
  closed: "Clôturé",
};

export type BudgetRow = {
  id: string;
  title: string;
  status: string;
  total_recettes_planned: number;
  total_depenses_planned: number;
  seasonName: string;
};

export async function fetchBudgets(supabase: SupabaseClient): Promise<BudgetRow[]> {
  const { data } = await supabase
    .from("budgets")
    .select("id, title, status, total_recettes_planned, total_depenses_planned, seasons(name)")
    .order("created_at", { ascending: false });

  return (data ?? []).map((b: any) => {
    const season = Array.isArray(b.seasons) ? b.seasons[0] : b.seasons;
    return {
      id: b.id,
      title: b.title,
      status: b.status,
      total_recettes_planned: Number(b.total_recettes_planned ?? 0),
      total_depenses_planned: Number(b.total_depenses_planned ?? 0),
      seasonName: season?.name ?? "",
    };
  });
}
