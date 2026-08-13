import { getSupabase } from "./supabase";
import { normalizePhone, phoneToAuthEmail } from "./phone";

type PhoneAuthCheck = {
  allowed: boolean;
  already_registered?: boolean;
  reason?: string;
  role?: string;
  display_name?: string;
};

export type AuthResult = { error?: string; success?: true };

function getAppUrl() {
  return process.env.EXPO_PUBLIC_APP_URL ?? "https://saffle-fc-academie.vercel.app";
}

async function checkPhone(phone: string): Promise<PhoneAuthCheck | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc("check_phone_auth", { p_phone: phone });
  if (error) return null;
  return data as PhoneAuthCheck;
}

export async function signInWithPhone(rawPhone: string, password: string): Promise<AuthResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone || !password) {
    return { error: "Numéro de téléphone et mot de passe requis." };
  }

  const check = await checkPhone(phone);
  if (!check?.allowed) {
    return { error: "Ce numéro n'est pas reconnu. Contactez le club si votre enfant est déjà inscrit." };
  }
  if (!check.already_registered) {
    return { error: "Compte non activé. Utilisez « Première connexion » pour créer votre accès." };
  }

  const supabase = getSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email: phoneToAuthEmail(phone),
    password,
  });

  if (error) {
    return { error: "Numéro ou mot de passe incorrect." };
  }
  return { success: true };
}

export async function activateAccount(
  rawPhone: string,
  password: string,
  passwordConfirm: string,
): Promise<AuthResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone || !password) {
    return { error: "Numéro de téléphone et mot de passe requis." };
  }
  if (password.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères." };
  }
  if (password !== passwordConfirm) {
    return { error: "Les mots de passe ne correspondent pas." };
  }

  // La création du compte (auth.admin.createUser) exige la clé service_role,
  // jamais embarquée dans l'app mobile : on passe par l'API sécurisée du site web.
  let response: Response;
  try {
    response = await fetch(`${getAppUrl()}/api/mobile-activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, password }),
    });
  } catch {
    return { error: "Impossible de contacter le serveur. Vérifiez votre connexion." };
  }

  const body = (await response.json().catch(() => ({}))) as { error?: string; success?: boolean };

  if (!response.ok || !body.success) {
    return { error: body.error ?? "Activation échouée. Contactez le club." };
  }

  const supabase = getSupabase();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: phoneToAuthEmail(phone),
    password,
  });

  if (signInError) {
    return { error: "Compte activé. Retournez à l'écran de connexion pour vous connecter." };
  }

  return { success: true };
}

export async function signOut() {
  const supabase = getSupabase();
  await supabase.auth.signOut();
}

/** Suppression définitive du compte Auth (pont web / App Store 5.1.1). */
export async function deleteAccount(): Promise<AuthResult> {
  const supabase = getSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return { error: "Session expirée, reconnectez-vous." };
  }

  let response: Response;
  try {
    response = await fetch(`${getAppUrl()}/api/mobile-delete-account`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    return { error: "Impossible de contacter le serveur. Vérifiez votre connexion." };
  }

  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    success?: boolean;
  };

  if (!response.ok || !body.success) {
    return {
      error: body.error ?? "Impossible de supprimer le compte. Contactez le club.",
    };
  }

  await supabase.auth.signOut();
  return { success: true };
}
