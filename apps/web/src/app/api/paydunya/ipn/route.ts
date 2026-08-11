import "server-only";

import { handlePaydunyaIpn, ipnDepsFromRequest } from "@/lib/paydunya/ipn";

/**
 * IPN PayDunya — confirmation automatique.
 *
 * L'IPN reste DÉSACTIVÉ côté tableau de bord marchand PayDunya jusqu'à la
 * recette T13. Cette route traite réellement les POST (plus de 503 stub),
 * mais ne doit recevoir de trafic fournisseur qu'après activation manuelle
 * en recette.
 *
 * Vérification locale sans sandbox : voir
 * `features/2026-08-paydunya/5-backlog.md` (T4) et
 * `scripts/paydunya-ipn-replay.sh`. Les en-têtes x-saffle-* ne s'activent
 * que si ALLOW_MOCK=true ET env non-production ET PAYDUNYA_MODE≠live
 * (ADR-0021 §8).
 */
export async function POST(request: Request) {
  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }

  const deps = ipnDepsFromRequest(request);
  const { response } = await handlePaydunyaIpn(rawBody, deps);
  return response;
}

export async function GET() {
  return Response.json(
    {
      error: "method_not_allowed",
      detail: "IPN PayDunya : POST uniquement.",
    },
    { status: 405 },
  );
}
