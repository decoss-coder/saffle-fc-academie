import Link from "next/link";
import { DashboardShell, requireAdmin } from "@/lib/auth";
import { navActionClass } from "@/lib/dashboard-ui";
import { InfoBanner } from "@/components/info-banner";
import { ImportForm } from "./import-form";

/** Un objectif : ajouter plusieurs joueurs d'un coup depuis un tableau. */
export default async function ImportJoueursPage() {
  const { user, profile } = await requireAdmin();
  return (
    <DashboardShell
      title="Importer des joueurs"
      breadcrumbs={[{ label: "Club", href: "/dashboard" }, { label: "Joueurs", href: "/dashboard/joueurs" }, { label: "Import" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<Link href="/dashboard/joueurs" className={navActionClass}>Retour</Link>}
    >
      <InfoBanner title="Format attendu">
        <p>Collez un tableau avec les colonnes <strong>nom;prenom;naissance;sexe;equipe;telephone</strong> (téléphone facultatif). Équipes : U12, U16, Équipe A, Équipe B. « Vérifier » n&apos;écrit rien. Les matricules sont générés automatiquement.</p>
      </InfoBanner>
      <ImportForm />
    </DashboardShell>
  );
}
