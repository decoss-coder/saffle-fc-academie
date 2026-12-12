import Link from "next/link";
import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { navActionClass, primaryActionClass } from "@/lib/dashboard-ui";
import { InfoBanner } from "@/components/info-banner";
import { savePreferences } from "./actions";

/** Un objectif : choisir par quels canaux je reçois les rappels. */
export default async function PreferencesPage() {
  const { user, profile } = await requireUser();
  const supabase = await createClient();
  const { data: prefs } = await supabase
    .from("notification_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <DashboardShell
      title="Mes canaux de rappel"
      breadcrumbs={[
        { label: "Pilotage", href: "/dashboard" },
        { label: "Notifications", href: "/dashboard/notifications" },
        { label: "Canaux" },
      ]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<Link href="/dashboard/notifications" className={navActionClass}>Retour</Link>}
    >
      <InfoBanner title="Rappels de cotisation et de convocation">
        <p>
          Les SMS et WhatsApp ne partiront qu&apos;une fois un fournisseur branché par le club.
          Vos choix sont déjà enregistrés.
        </p>
      </InfoBanner>
      <form action={savePreferences} className="max-w-xl space-y-4 rounded-2xl border border-green-200 bg-white p-6 shadow-sm">
        <label className="flex items-center gap-3 text-sm text-green-900">
          <input type="checkbox" name="push" defaultChecked={prefs?.push_enabled ?? true} /> Notification sur l&apos;application
        </label>
        <label className="flex items-center gap-3 text-sm text-green-900">
          <input type="checkbox" name="sms" defaultChecked={prefs?.sms_enabled ?? false} /> SMS
        </label>
        <label className="flex items-center gap-3 text-sm text-green-900">
          <input type="checkbox" name="whatsapp" defaultChecked={prefs?.whatsapp_enabled ?? false} /> WhatsApp
        </label>
        <div className="flex gap-4 text-sm text-green-900">
          <label>Pas de message de <input type="time" name="quiet_start" defaultValue={prefs?.quiet_start?.slice(0, 5) ?? ""} className="ml-1 rounded border border-green-200 px-2 py-1" /></label>
          <label>à <input type="time" name="quiet_end" defaultValue={prefs?.quiet_end?.slice(0, 5) ?? ""} className="ml-1 rounded border border-green-200 px-2 py-1" /></label>
        </div>
        <button type="submit" className={primaryActionClass}>Enregistrer</button>
      </form>
    </DashboardShell>
  );
}
