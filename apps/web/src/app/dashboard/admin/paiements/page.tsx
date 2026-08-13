import { DashboardShell, requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { InfoBanner } from "@/components/info-banner";
import {
  getPaydunyaEnabled,
  getWaveDirectEnabled,
} from "@/lib/settings/app-settings";
import { togglePaymentFlag } from "./actions";

export default async function AdminPaiementsFlagsPage() {
  const { user, profile } = await requireUser();
  if (profile.role !== "admin") {
    redirect("/dashboard");
  }

  const [paydunyaEnabled, waveDirectEnabled] = await Promise.all([
    getPaydunyaEnabled(),
    getWaveDirectEnabled(),
  ]);

  return (
    <DashboardShell
      title="Paiements en ligne"
      breadcrumbs={[
        { label: "Admin", href: "/dashboard/admin/agents" },
        { label: "Paiements" },
      ]}
      userName={profile.full_name || user.email || "Admin"}
      userRole={profile.role}
    >
      <InfoBanner>
        Ces interrupteurs agissent immédiatement (sans redéploiement). En
        incident PayDunya : désactivez PayDunya et activez Wave direct.
      </InfoBanner>

      <section className="space-y-4 rounded-2xl border border-green-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-green-900">PayDunya</h2>
        <p className="text-sm text-green-700">
          État actuel :{" "}
          <strong>{paydunyaEnabled ? "activé" : "désactivé"}</strong>
        </p>
        <form action={togglePaymentFlag}>
          <input type="hidden" name="key" value="paydunya_enabled" />
          <input
            type="hidden"
            name="value"
            value={paydunyaEnabled ? "false" : "true"}
          />
          <button
            type="submit"
            className="rounded-full bg-green-800 px-5 py-2 text-sm text-white hover:bg-green-700"
          >
            {paydunyaEnabled ? "Désactiver PayDunya" : "Activer PayDunya"}
          </button>
        </form>
      </section>

      <section className="space-y-4 rounded-2xl border border-green-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-green-900">Wave direct (secours)</h2>
        <p className="text-sm text-green-700">
          État actuel :{" "}
          <strong>{waveDirectEnabled ? "activé" : "désactivé"}</strong>
        </p>
        <form action={togglePaymentFlag}>
          <input type="hidden" name="key" value="wave_direct_enabled" />
          <input
            type="hidden"
            name="value"
            value={waveDirectEnabled ? "false" : "true"}
          />
          <button
            type="submit"
            className="rounded-full border border-green-800 px-5 py-2 text-sm text-green-900 hover:bg-green-50"
          >
            {waveDirectEnabled ? "Désactiver Wave direct" : "Activer Wave direct"}
          </button>
        </form>
      </section>
    </DashboardShell>
  );
}
