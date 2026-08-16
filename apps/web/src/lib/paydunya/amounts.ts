/**
 * Normalisation stricte des montants fournisseur en entier XOF (FCFA).
 * Port logique de Aviaschoolpay `MontantProvider` — pas de simple cast (int).
 *
 * Accepté : 50000 · "50000" · "50000.00" · "50000.0" · 50000.0
 * Refusé  : "50000.01" · espaces · suffixes · négatifs · NaN · notation scientifique
 */

const MAX_XOF = 1_000_000_000;

function clamp(amount: number): number | null {
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_XOF) {
    return null;
  }
  return amount;
}

export function normalizeXof(value: unknown): number | null {
  if (typeof value === "boolean") {
    return null;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return null;
    }
    if (Math.floor(value) !== value) {
      return null;
    }
    return clamp(value);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      return null;
    }

    if (/^\d+$/.test(trimmed)) {
      return clamp(Number(trimmed));
    }

    const decimalMatch = /^(\d+)\.0+$/.exec(trimmed);
    if (decimalMatch) {
      return clamp(Number(decimalMatch[1]));
    }

    return null;
  }

  return null;
}

/** Extrait le montant brut d'une facture PayDunya confirmée (`invoice.total_amount`). */
export function grossAmountFromInvoice(
  invoice: Record<string, unknown> | null | undefined,
): number | null {
  if (!invoice) {
    return null;
  }
  return normalizeXof(invoice.total_amount);
}
