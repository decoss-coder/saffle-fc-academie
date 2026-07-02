import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DashboardShell,
  canManagePhones,
  requireCommitteeViewer,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRole } from "@/lib/roles";
import { navActionClass } from "@/lib/dashboard-ui";
import { InfoBanner } from "@/components/info-banner";
import { StatusBadge } from "@/components/status-badge";
import { normalizePhone, phoneFromPathSegment } from "@/lib/phone";
import { isCommitteeMemberRole } from "@/lib/staff/registry";
import { updateMember } from "../actions";
import { StaffMemberForm } from "../staff-member-form";
import { MemberSecondaryActions } from "../member-secondary-actions";

export default async function StaffMemberDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { memberId } = await params;
  const { from } = await searchParams;

  const { user, profile } = await requireCommitteeViewer();
  const canManage = canManagePhones(profile.role, profile.isSuperAdmin);
  const supabase = await createClient();
  const memberKey = decodeURIComponent(memberId).trim();
  const staffSelect =
    "id, phone_normalized, role, full_name, position_title, linked_user_id, created_at";
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      memberKey,
    );

  let entry = null;

  if (isUuid) {
    const { data } = await supabase
      .from("phone_registry")
      .select(staffSelect)
      .eq("id", memberKey)
      .neq("role", "parent")
      .maybeSingle();
    entry = data;
  } else {
    const phoneNormalized = phoneFromPathSegment(memberKey);
    if (!phoneNormalized) notFound();
    const legacyPhone = memberKey.replace(/\D/g, "");
    const internationalPrefixPhone = legacyPhone.startsWith("00")
      ? normalizePhone(legacyPhone.slice(2))
      : null;
    const phoneCandidates = Array.from(
      new Set(
        [phoneNormalized, internationalPrefixPhone, legacyPhone].filter(Boolean),
      ),
    );
    const { data } = await supabase
      .from("phone_registry")
      .select(staffSelect)
      .in("phone_normalized", phoneCandidates)
      .neq("role", "parent")
      .order("phone_normalized", { ascending: true })
      .limit(1)
      .maybeSingle();
    entry = data;
  }

  if (!entry) notFound();

  const isCommittee = isCommitteeMemberRole(entry.role);
  const backHref =
    from === "comite"
      ? "/dashboard/comite?tab=membres"
      : "/dashboard/admin/agents";

  const redirectAfterDelete =
    from === "comite"
      ? "/dashboard/comite?tab=membres"
      : "/dashboard/admin/agents";

  return (
    <DashboardShell
      title={entry.full_name ?? "Fiche agent"}
      subtitle={formatRole(entry.role, entry.position_title)}
      breadcrumbs={[
        { label: "Administration", href: "/dashboard" },
        {
          label: isCommittee ? "Comité directeur" : "Agents",
          href: isCommittee ? "/dashboard/comite?tab=membres" : "/dashboard/admin/agents",
        },
        { label: entry.full_name ?? "Fiche" },
      ]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={
        <Link href={backHref} className={navActionClass}>
          ← Retour
        </Link>
      }
    >
      <div className="space-y-6">
        {isCommittee ? (
          <InfoBanner title="Membre du comité directeur">
            Cette personne figure dans le comité directeur. Les cotisations
            comité sont gérées dans{" "}
            <Link href="/dashboard/comite" className="font-medium underline">
              Comité directeur
            </Link>
            .
          </InfoBanner>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {entry.linked_user_id ? (
            <StatusBadge label="Compte activé" variant="good" />
          ) : (
            <StatusBadge label="En attente d'activation" variant="warn" />
          )}
        </div>

        {canManage ? (
          <>
            <StaffMemberForm
              mode="edit"
              action={updateMember}
              defaultValues={{
                phone_normalized: entry.phone_normalized,
                full_name: entry.full_name,
                position_title: entry.position_title,
                role: entry.role,
              }}
              from={from === "comite" ? "comite" : "agents"}
            />

            <section className="rounded-2xl border border-green-200 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-green-700">
                Actions
              </h3>
              <div className="mt-4">
                <MemberSecondaryActions
                  phone={entry.phone_normalized}
                  linkedUserId={entry.linked_user_id}
                  redirectAfterDelete={redirectAfterDelete}
                />
              </div>
            </section>
          </>
        ) : (
          <section className="grid gap-4 rounded-2xl border border-green-200 bg-white p-6 shadow-sm sm:grid-cols-2">
            <div>
              <p className="text-sm text-green-700">Téléphone</p>
              <p className="mt-1 font-medium text-green-950">{entry.phone_normalized}</p>
            </div>
            <div>
              <p className="text-sm text-green-700">Poste</p>
              <p className="mt-1 font-medium text-green-950">
                {formatRole(entry.role, entry.position_title)}
              </p>
            </div>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}
