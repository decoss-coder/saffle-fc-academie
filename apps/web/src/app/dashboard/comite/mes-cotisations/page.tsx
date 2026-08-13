import { Suspense } from "react";
import { DashboardShell } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";
import { InfoBanner } from "@/components/info-banner";
import { DueStatusBadge } from "@/components/due-status-badge";
import { StatusBadge } from "@/components/status-badge";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableTh,
  ListCount,
} from "@/components/data-table";
import { rowCompact } from "@/lib/dashboard-ui";
import {
  formatFcfa,
  PAYMENT_STATUS_LABELS,
  paymentStatusVariant,
} from "@/lib/payments/constants";
import { requireCommitteeMember } from "@/lib/permissions";
import { initiateCommitteeWavePayment, initiateCommitteePaydunyaPayment } from "../actions";
import { OnlinePaymentForm } from "@/components/online-payment-form";
import {
  getPaydunyaEnabled,
  getWaveDirectEnabled,
} from "@/lib/settings/app-settings";
import { MesCotisationsTabs } from "./mes-cotisations-tabs";

export default async function MesCotisationsComitePage({
  searchParams,
}: {
  searchParams: Promise<{
    wave?: string;
    paydunya?: string;
    error?: string;
    tab?: string;
  }>;
}) {
  const params = await searchParams;
  const activeTab = params.tab === "historique" ? "historique" : "en-cours";

  const { profile, user } = await requireCommitteeMember();
  const supabase = await createClient();
  const [paydunyaEnabled, waveDirectEnabled] = await Promise.all([
    getPaydunyaEnabled(),
    getWaveDirectEnabled(),
  ]);

  const { data: registry } = await supabase
    .from("phone_registry")
    .select("phone_normalized, full_name")
    .eq("linked_user_id", user.id)
    .maybeSingle();

  if (!registry) {
    return (
      <DashboardShell
        title="Mes cotisations comité"
        breadcrumbs={[
          { label: "Finance", href: "/dashboard" },
          { label: "Mes cotisations" },
        ]}
        userName={profile.full_name ?? "Utilisateur"}
        userRole={profile.role}
      >
        <EmptyState message="Compte non lié au registre du comité directeur." />
      </DashboardShell>
    );
  }

  const { data: dues } = await supabase
    .from("committee_dues")
    .select("id, label, amount_due, amount_paid, status, due_date")
    .eq("member_phone", registry.phone_normalized)
    .in("status", ["pending", "partial"])
    .order("due_date", { ascending: true });

  const { data: memberDues } = await supabase
    .from("committee_dues")
    .select("id")
    .eq("member_phone", registry.phone_normalized);

  const dueIds = (memberDues ?? []).map((d) => d.id);

  const { data: payments } = dueIds.length
    ? await supabase
        .from("committee_due_payments")
        .select(
          "id, amount, status, payment_method, paid_at, receipt_number, committee_due_id",
        )
        .in("committee_due_id", dueIds)
        .order("paid_at", { ascending: false })
        .limit(20)
    : { data: [] };

  const { data: allMemberDues } = await supabase
    .from("committee_dues")
    .select("id, label")
    .eq("member_phone", registry.phone_normalized);

  const dueLabels = new Map(
    (allMemberDues ?? []).map((d) => [d.id, d.label]),
  );

  const waveMessage =
    params.wave === "success"
      ? "Paiement Wave effectué. Le trésorier confirmera sous peu."
      : params.wave === "error"
        ? "Paiement annulé ou échoué."
        : null;

  const paydunyaMessage =
    params.paydunya === "success"
      ? "Paiement reçu. La confirmation apparaît sous peu — actualisez si besoin."
      : params.paydunya === "cancel"
        ? "Paiement annulé. Vous pouvez réessayer quand vous voulez."
        : null;

  const errorMessage =
    params.error === "paydunya_pending"
      ? "Le paiement est en cours de vérification. Actualisez dans un instant."
      : params.error === "invalid_amount"
        ? "Montant invalide : minimum 100 FCFA et au plus le reste dû."
        : params.error
          ? "Une erreur est survenue."
          : null;

  return (
    <DashboardShell
      title="Mes cotisations comité"
      breadcrumbs={[
        { label: "Finance", href: "/dashboard" },
        { label: "Mes cotisations" },
      ]}
      userName={profile.full_name ?? "Utilisateur"}
      userRole={profile.role}
    >
      <InfoBanner>
        Cotisations du comité directeur pour {registry.full_name}. Le club ne
        facture aucun frais supplémentaire.
      </InfoBanner>

      {waveMessage && <InfoBanner title="Wave">{waveMessage}</InfoBanner>}
      {paydunyaMessage && (
        <InfoBanner title="Paiement">{paydunyaMessage}</InfoBanner>
      )}
      {errorMessage && <InfoBanner title="Erreur">{errorMessage}</InfoBanner>}

      <Suspense fallback={<div className="h-10" />}>
        <MesCotisationsTabs
          activeTab={activeTab}
          pendingCount={dues?.length ?? 0}
          historyCount={payments?.length ?? 0}
        />
      </Suspense>

      {activeTab === "en-cours" ? (
        <section className="space-y-4">
          {!dues?.length ? (
            <EmptyState message="Aucune cotisation en attente." />
          ) : (
            dues.map((due) => {
              const remaining = Number(due.amount_due) - Number(due.amount_paid);
              return (
                <article
                  key={due.id}
                  className="rounded-2xl border border-green-200 bg-white p-6 shadow-sm"
                >
                  <h3 className="text-lg font-semibold text-green-900">
                    {due.label}
                  </h3>
                  <p className="mt-2 text-sm text-green-700">
                    Reste : <strong>{formatFcfa(remaining)}</strong>
                    {" · "}
                    <DueStatusBadge status={due.status} />
                  </p>
                  {remaining >= 100 && (
                    <div className="mt-4 space-y-3">
                      {paydunyaEnabled && (
                        <OnlinePaymentForm
                          action={initiateCommitteePaydunyaPayment}
                          dueId={due.id}
                          remaining={remaining}
                          returnPath="/dashboard/comite/mes-cotisations"
                          submitLabel="Payer en ligne"
                        />
                      )}
                      {waveDirectEnabled && (
                        <OnlinePaymentForm
                          action={initiateCommitteeWavePayment}
                          dueId={due.id}
                          remaining={remaining}
                          returnPath="/dashboard/comite/mes-cotisations"
                          submitLabel="Payer avec Wave"
                          variant="secondary"
                        />
                      )}
                      {!paydunyaEnabled && !waveDirectEnabled && (
                        <p className="text-sm text-amber-800">
                          Paiement en ligne momentanément indisponible.
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      ) : null}

      {activeTab === "historique" ? (
        <section className="space-y-3">
          {!payments?.length ? (
            <EmptyState message="Aucun paiement enregistré pour le moment." />
          ) : (
            <DataTable
              count={
                <ListCount
                  count={payments.length}
                  label="paiement"
                  labelPlural="paiements"
                />
              }
            >
              <DataTableHead>
                <tr>
                  <DataTableTh>Date</DataTableTh>
                  <DataTableTh>Cotisation</DataTableTh>
                  <DataTableTh>Montant</DataTableTh>
                  <DataTableTh>Statut</DataTableTh>
                  <DataTableTh>Reçu</DataTableTh>
                </tr>
              </DataTableHead>
              <DataTableBody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className={rowCompact}>
                      {p.paid_at
                        ? new Date(p.paid_at).toLocaleDateString("fr-CI")
                        : "—"}
                    </td>
                    <td className={rowCompact}>
                      {dueLabels.get(p.committee_due_id) ?? "—"}
                    </td>
                    <td className={rowCompact}>
                      {formatFcfa(Number(p.amount))}
                    </td>
                    <td className={rowCompact}>
                      <StatusBadge
                        label={PAYMENT_STATUS_LABELS[p.status] ?? p.status}
                        variant={paymentStatusVariant(p.status)}
                      />
                    </td>
                    <td className={`${rowCompact} font-mono text-xs`}>
                      {p.receipt_number ?? "—"}
                    </td>
                  </tr>
                ))}
              </DataTableBody>
            </DataTable>
          )}
        </section>
      ) : null}
    </DashboardShell>
  );
}
