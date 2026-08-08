// Miroir de apps/web/src/lib/salaries/constants.ts + dashboard/salaires/page.tsx
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BadgeVariant } from "./theme";

export const SALARY_STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  paid: "Payé",
  cancelled: "Annulé",
};

export function salaryStatusVariant(status: string): BadgeVariant {
  if (status === "paid") return "good";
  if (status === "cancelled") return "neutral";
  return "warn";
}

export type SalaryLineRow = {
  id: string;
  label: string;
  period_month: string;
  amount: number;
  status: string;
  payment_method: string | null;
  beneficiaryName: string;
};

export async function fetchSalaryLines(supabase: SupabaseClient, status?: string): Promise<SalaryLineRow[]> {
  let query = supabase
    .from("staff_salary_lines")
    .select("id, label, period_month, amount, status, payment_method, beneficiary_phone")
    .order("period_month", { ascending: false });
  if (status) query = query.eq("status", status);

  const { data } = await query;
  const rows = (data ?? []) as any[];
  if (!rows.length) return [];

  const phones = [...new Set(rows.map((r) => r.beneficiary_phone))];
  const { data: registry } = await supabase
    .from("phone_registry")
    .select("phone_normalized, full_name")
    .in("phone_normalized", phones);
  const nameByPhone = new Map((registry ?? []).map((r: any) => [r.phone_normalized, r.full_name]));

  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    period_month: r.period_month,
    amount: Number(r.amount),
    status: r.status,
    payment_method: r.payment_method,
    beneficiaryName: nameByPhone.get(r.beneficiary_phone) ?? r.beneficiary_phone,
  }));
}
