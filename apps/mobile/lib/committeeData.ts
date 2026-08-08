// Miroir de apps/web/src/app/dashboard/comite/* (membres + cotisations)
import type { SupabaseClient } from "@supabase/supabase-js";
import { COMMITTEE_ROLES } from "./permissions";

export const ROLE_POSITION_LABELS: Record<string, string> = {
  admin: "Administrateur",
  president: "Président",
  board: "Comité directeur",
  treasurer: "Trésorier",
  communication: "Communication",
  logistics: "Logistique",
};

export type CommitteeMember = {
  phone_normalized: string;
  full_name: string;
  role: string;
  position_title: string | null;
};

export async function fetchCommitteeMembers(supabase: SupabaseClient): Promise<CommitteeMember[]> {
  const { data } = await supabase
    .from("phone_registry")
    .select("phone_normalized, full_name, role, position_title")
    .in("role", COMMITTEE_ROLES)
    .order("full_name");
  return (data ?? []) as CommitteeMember[];
}

export type CommitteeDueRow = {
  id: string;
  label: string;
  amount_due: number;
  amount_paid: number;
  remaining: number;
  status: string;
  due_date: string | null;
  memberName: string;
};

export async function fetchCommitteeDues(supabase: SupabaseClient): Promise<CommitteeDueRow[]> {
  const { data } = await supabase
    .from("committee_dues")
    .select("id, label, amount_due, amount_paid, status, due_date, member_phone, phone_registry(full_name)")
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });

  return (data ?? []).map((d: any) => {
    const registry = Array.isArray(d.phone_registry) ? d.phone_registry[0] : d.phone_registry;
    const amount_due = Number(d.amount_due);
    const amount_paid = Number(d.amount_paid);
    return {
      id: d.id,
      label: d.label,
      amount_due,
      amount_paid,
      remaining: amount_due - amount_paid,
      status: d.status,
      due_date: d.due_date,
      memberName: registry?.full_name ?? d.member_phone,
    };
  });
}

export type PendingCommitteePayment = {
  id: string;
  amount: number;
  memberName: string;
  dueLabel: string;
};

export async function fetchPendingCommitteePayments(supabase: SupabaseClient): Promise<PendingCommitteePayment[]> {
  const { data } = await supabase
    .from("committee_due_payments")
    .select("id, amount, committee_dues(label, phone_registry(full_name))")
    .eq("status", "pending")
    .order("paid_at", { ascending: false });

  return (data ?? []).map((p: any) => {
    const due = Array.isArray(p.committee_dues) ? p.committee_dues[0] : p.committee_dues;
    const registry = due ? (Array.isArray(due.phone_registry) ? due.phone_registry[0] : due.phone_registry) : null;
    return {
      id: p.id,
      amount: Number(p.amount),
      memberName: registry?.full_name ?? "Membre",
      dueLabel: due?.label ?? "Cotisation",
    };
  });
}

export async function confirmCommitteePayment(supabase: SupabaseClient, paymentId: string) {
  return supabase.rpc("confirm_committee_payment", { p_payment_id: paymentId });
}

// --- Portail "Mes cotisations" (membre du comité connecté) ---

export type MyCommitteeDue = {
  id: string;
  label: string;
  remaining: number;
  status: string;
  due_date: string | null;
};

export type MyCommitteePaymentHistory = {
  id: string;
  amount: number;
  status: string;
  payment_method: string | null;
  paid_at: string | null;
  receipt_number: string | null;
  dueLabel: string;
};

export async function fetchMyRegistryPhone(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await supabase
    .from("phone_registry")
    .select("phone_normalized")
    .eq("linked_user_id", userId)
    .maybeSingle();
  return data?.phone_normalized ?? null;
}

export async function fetchMyCommitteeDues(supabase: SupabaseClient, phone: string): Promise<MyCommitteeDue[]> {
  const { data } = await supabase
    .from("committee_dues")
    .select("id, label, amount_due, amount_paid, status, due_date")
    .eq("member_phone", phone)
    .in("status", ["pending", "partial"])
    .order("due_date", { ascending: true });

  return (data ?? []).map((d: any) => ({
    id: d.id,
    label: d.label,
    remaining: Number(d.amount_due) - Number(d.amount_paid),
    status: d.status,
    due_date: d.due_date,
  }));
}

export async function fetchMyCommitteePaymentHistory(
  supabase: SupabaseClient,
  phone: string,
  limit = 20,
): Promise<MyCommitteePaymentHistory[]> {
  const { data: allDues } = await supabase.from("committee_dues").select("id, label").eq("member_phone", phone);
  const dueIds = (allDues ?? []).map((d: any) => d.id);
  if (!dueIds.length) return [];
  const labelById = new Map((allDues ?? []).map((d: any) => [d.id, d.label]));

  const { data } = await supabase
    .from("committee_due_payments")
    .select("id, amount, status, payment_method, paid_at, receipt_number, committee_due_id")
    .in("committee_due_id", dueIds)
    .order("paid_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((p: any) => ({
    id: p.id,
    amount: Number(p.amount),
    status: p.status,
    payment_method: p.payment_method,
    paid_at: p.paid_at,
    receipt_number: p.receipt_number,
    dueLabel: labelById.get(p.committee_due_id) ?? "Cotisation",
  }));
}
