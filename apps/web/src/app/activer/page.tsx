import Link from "next/link";
import { PhoneAuthForm } from "@/components/phone-auth-form";
import { AuthLayout } from "@/components/auth-layout";
import { activateAccount } from "@/app/auth/actions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatPhoneDisplay, phoneFromPathSegment } from "@/lib/phone";

export default async function ActiverPage({
  searchParams,
}: {
  searchParams: Promise<{ phone?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();
  const phoneSegment = params.phone?.trim() ?? "";
  const defaultPhone = phoneSegment
    ? formatPhoneDisplay(phoneFromPathSegment(phoneSegment) ?? phoneSegment)
    : undefined;

  return (
    <AuthLayout
      title="Première connexion"
      subtitle="Activation du compte"
      headerAction={{ href: "/login", label: "Se connecter", variant: "outline" }}
    >
      {!configured ? (
        <div className="space-y-4">
          <p className="text-sm leading-6 text-[#3f4b43]">
            Configuration Supabase en cours. Réessayez dans quelques minutes.
          </p>
          <Link
            href="/"
            className="inline-flex rounded-full border border-[#d8b451]/40 px-5 py-2 text-sm font-semibold text-[#06110b] transition hover:bg-[#f2ead5]"
          >
            Retour à l&apos;accueil
          </Link>
        </div>
      ) : (
        <PhoneAuthForm
          mode="activate"
          action={activateAccount}
          defaultPhone={defaultPhone}
        />
      )}
    </AuthLayout>
  );
}
