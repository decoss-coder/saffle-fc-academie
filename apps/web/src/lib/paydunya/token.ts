/**
 * Filtre de forme du jeton facture PayDunya — rejet local avant tout appel sortant.
 * Charset / longueur bornés : pas de validation cryptographique (la re-vérif serveur fait foi).
 */
const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;

export function isValidPaydunyaToken(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token.trim());
}

/** Préfixes de `client_reference` que nous générons (prepare). */
export function looksLikeOurClientReference(reference: string | null | undefined): boolean {
  if (!reference) return false;
  const ref = reference.trim();
  return (
    ref.startsWith("pay-player-") ||
    ref.startsWith("pay-committee-") ||
    ref.startsWith("pay-comite-")
  );
}
