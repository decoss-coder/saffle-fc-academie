import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone, phoneToAuthEmail } from "@/lib/phone";

// Endpoint public utilisé par l'app mobile pour activer un compte.
// L'app mobile ne peut pas appeler auth.admin.createUser() directement
// (ça exige la clé service_role, jamais embarquée dans un client).
export async function POST(request: Request) {
  let body: { phone?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const phone = normalizePhone(String(body.phone ?? ""));
  const password = String(body.password ?? "");

  if (!phone || !password) {
    return NextResponse.json(
      { error: "Numéro de téléphone et mot de passe requis." },
      { status: 400 },
    );
  }

  if (password.length < 8) {
    return NextResponse.json(
      { error: "Le mot de passe doit contenir au moins 8 caractères." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Activation temporairement indisponible. Contactez l'administrateur du club." },
      { status: 503 },
    );
  }

  const { data: check, error: checkError } = await admin.rpc("check_phone_auth", {
    p_phone: phone,
  });

  if (checkError || !check?.allowed) {
    return NextResponse.json(
      { error: "Ce numéro n'est pas enregistré par le club. Vérifiez le numéro ou contactez l'administration." },
      { status: 404 },
    );
  }

  if (check.already_registered) {
    return NextResponse.json(
      { error: "Ce numéro a déjà un compte. Connectez-vous avec votre mot de passe." },
      { status: 409 },
    );
  }

  const email = phoneToAuthEmail(phone);

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: check.display_name ?? "Utilisateur",
      phone,
    },
  });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: "Impossible d'activer le compte. Réessayez ou contactez le club." },
      { status: 500 },
    );
  }

  const { error: activationError } = await admin.rpc("complete_phone_activation", {
    p_user_id: created.user.id,
    p_phone: phone,
  });

  if (activationError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json(
      { error: "Activation échouée. Contactez le club." },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true, email });
}
