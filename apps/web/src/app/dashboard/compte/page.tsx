import { DashboardShell, requireUser } from "@/lib/auth";
import { InfoBanner } from "@/components/info-banner";
import { DeleteAccountForm } from "./delete-account-form";

export default async function ComptePage() {
  const { user, profile } = await requireUser();

  return (
    <DashboardShell
      title="Mon compte"
      breadcrumbs={[{ label: "Compte" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
    >
      <InfoBanner>
        Gérez votre accès à la plateforme. La suppression de compte est
        définitive côté connexion.
      </InfoBanner>

      <section className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-red-900">
          Supprimer mon compte
        </h2>
        <div className="mt-4">
          <DeleteAccountForm />
        </div>
      </section>
    </DashboardShell>
  );
}
