import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { navActionClass, primaryActionClass } from "@/lib/dashboard-ui";
import { sendMessage, hideMessage } from "../actions";

/** Un objectif : lire et répondre dans une conversation. */
export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, profile } = await requireUser();
  const supabase = await createClient();

  const { data: thread } = await supabase.from("message_threads").select("id, players ( first_name, last_name )").eq("id", id).maybeSingle();
  if (!thread) notFound();
  const { data: messages } = await supabase.from("messages").select("id, sender_id, body, is_hidden, created_at").eq("thread_id", id).order("created_at");
  const moderator = ["admin", "president"].includes(profile.role) || profile.isSuperAdmin;
  const player = Array.isArray(thread.players) ? thread.players[0] : thread.players;

  return (
    <DashboardShell
      title={`Conversation — ${player ? `${player.first_name} ${player.last_name}` : "joueur"}`}
      breadcrumbs={[{ label: "Messages", href: "/dashboard/messages" }, { label: "Conversation" }]}
      userName={profile.full_name || user.email || "Utilisateur"}
      userRole={profile.role}
      actions={<Link href="/dashboard/messages" className={navActionClass}>Retour</Link>}
    >
      <ul className="space-y-2">
        {(messages ?? []).map((m) => (
          <li key={m.id} className={`max-w-xl rounded-2xl p-3 text-sm shadow-sm ${m.sender_id === user.id ? "ml-auto bg-green-100" : "bg-white border border-green-200"}`}>
            <p className={m.is_hidden ? "italic text-slate-400" : "text-slate-800"}>{m.is_hidden ? "Message masqué par l'administration" : m.body}</p>
            <p className="mt-1 text-xs text-slate-500">{new Intl.DateTimeFormat("fr-CI", { dateStyle: "short", timeStyle: "short" }).format(new Date(m.created_at))}</p>
            {moderator && !m.is_hidden ? (
              <form action={hideMessage}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="thread_id" value={id} /><button className="text-xs text-red-700 underline">Masquer</button></form>
            ) : null}
          </li>
        ))}
      </ul>
      {moderator ? null : (
        <form action={sendMessage} className="flex gap-3">
          <input type="hidden" name="thread_id" value={id} />
          <input name="body" required maxLength={2000} placeholder="Votre message" className="flex-1 rounded-xl border border-green-200 px-3 py-2 text-sm" />
          <button className={primaryActionClass}>Envoyer</button>
        </form>
      )}
    </DashboardShell>
  );
}
