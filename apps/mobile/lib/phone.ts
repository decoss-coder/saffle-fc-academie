import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Normalise un numéro vers le format international (+...) — miroir de apps/web/src/lib/phone.ts */
export function normalizePhone(raw: string): string | null {
  const value = raw.trim();
  const digits = value.replace(/\D/g, "");
  if (!digits) return null;

  const internationalValue =
    value.startsWith("+")
      ? value
      : digits.startsWith("00") && digits.length > 11
        ? `+${digits.slice(2)}`
        : digits.length >= 11 && !digits.startsWith("0")
          ? `+${digits}`
          : null;

  if (internationalValue) {
    const parsed = parsePhoneNumberFromString(internationalValue);
    if (parsed?.isValid()) {
      return parsed.number;
    }
  }

  const localParsed = parsePhoneNumberFromString(value, "CI");
  if (localParsed?.isValid()) {
    return localParsed.number;
  }

  return null;
}

/** Email technique Supabase dérivé du téléphone (même convention que le web) */
export function phoneToAuthEmail(normalizedPhone: string): string {
  return `${normalizedPhone.replace(/\D/g, "")}@phone.saffle-fc.local`;
}

export function formatPhoneDisplay(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("225")) {
    const local = digits.slice(3);
    return `+225 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)} ${local.slice(8)}`;
  }
  if (digits.length >= 10) {
    const cc = digits.length > 10 ? digits.slice(0, digits.length - 10) : "";
    const rest = digits.slice(-10);
    const chunks = rest.match(/.{1,2}/g) ?? [rest];
    return cc ? `+${cc} ${chunks.join(" ")}` : `+${digits}`;
  }
  return normalizedPhone;
}
