// Miroir de apps/web/src/app/dashboard/admin/agents/page.tsx
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAgentRole } from "./permissions";
import { ROLE_POSITION_LABELS } from "./committeeData";

export const AGENT_ROLE_LABELS: Record<string, string> = {
  ...ROLE_POSITION_LABELS,
  coach: "Entraîneur",
};

export type AgentRow = {
  id: string;
  phone_normalized: string;
  role: string;
  full_name: string;
  position_title: string | null;
  activated: boolean;
};

export async function fetchAgents(supabase: SupabaseClient): Promise<AgentRow[]> {
  const { data } = await supabase
    .from("phone_registry")
    .select("id, phone_normalized, role, full_name, position_title, linked_user_id")
    .neq("role", "parent")
    .order("created_at", { ascending: false });

  return (data ?? [])
    .filter((r: any) => isAgentRole(r.role))
    .map((r: any) => ({
      id: r.id,
      phone_normalized: r.phone_normalized,
      role: r.role,
      full_name: r.full_name,
      position_title: r.position_title,
      activated: Boolean(r.linked_user_id),
    }));
}
