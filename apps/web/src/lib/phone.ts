import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Normalise un numéro vers le format international (+...) */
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

/** Segment d'URL sans caractères spéciaux (évite les 404 avec + / %2B). */
export function phoneToPathSegment(normalizedPhone: string): string {
  return normalizedPhone.replace(/\D/g, "");
}

/** Retrouve le numéro normalisé depuis un segment de route dynamique. */
export function phoneFromPathSegment(segment: string): string | null {
  const raw = decodeURIComponent(segment).trim();
  if (!raw) return null;

  const direct = normalizePhone(raw);
  if (direct) return direct;

  return normalizePhone(raw.replace(/\D/g, ""));
}

/** Email technique Supabase dérivé du téléphone */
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

/** Masque partiel pour affichage RGPD (+225 07 •• •• 33) */
export function maskPhoneDisplay(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("225")) {
    const local = digits.slice(3);
    return `+225 ${local.slice(0, 2)} •• •• ${local.slice(8)}`;
  }
  if (digits.length > 4) {
    const formatted = formatPhoneDisplay(normalizedPhone);
    const prefix = formatted.split(" ").slice(0, 2).join(" ");
    return `${prefix} •• ${digits.slice(-2)}`;
  }
  return "••••";
}

export function buildActivationPath(phone: string): string {
  const normalized = normalizePhone(phone);
  if (!normalized) return "/activer";
  return `/activer?phone=${phoneToPathSegment(normalized)}`;
}

export function buildActivationUrl(siteUrl: string, phone: string): string {
  const base = siteUrl.replace(/\/$/, "");
  return `${base}${buildActivationPath(phone)}`;
}

export function buildActivationMessage(siteUrl: string, phone: string): string {
  return `Activez votre compte ${buildActivationUrl(siteUrl, phone)} avec votre numéro ${formatPhoneDisplay(phone)}.`;
}
