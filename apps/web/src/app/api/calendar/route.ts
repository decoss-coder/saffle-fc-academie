import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getLinkedPlayerIds } from "@/lib/guardians";

function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** Agenda (.ics) des convocations à venir des enfants liés au compte connecté. */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Non connecté", { status: 401 });

  const playerIds = await getLinkedPlayerIds(supabase, auth.user.id);
  if (playerIds.length === 0) return new NextResponse("Aucun enfant lié", { status: 404 });

  const { data: entries } = await supabase
    .from("convocation_entries")
    .select("id, players ( first_name ), convocations ( title, event_date, location )")
    .in("player_id", playerIds)
    .gte("convocations.event_date", new Date().toISOString());

  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SAFFLE FF Academie CI//FR", "CALSCALE:GREGORIAN"];
  for (const e of entries ?? []) {
    const conv = Array.isArray(e.convocations) ? e.convocations[0] : e.convocations;
    const player = Array.isArray(e.players) ? e.players[0] : e.players;
    if (!conv) continue;
    const start = new Date(conv.event_date);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@saffle-fc-academie`,
      `DTSTAMP:${icsDate(new Date())}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(end)}`,
      `SUMMARY:${esc(`${conv.title}${player ? ` — ${player.first_name}` : ""}`)}`,
      ...(conv.location ? [`LOCATION:${esc(conv.location)}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");

  return new NextResponse(lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="saffle-convocations.ics"',
    },
  });
}
