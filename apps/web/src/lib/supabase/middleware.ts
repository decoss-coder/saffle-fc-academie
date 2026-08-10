import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const protectedRoutes = ["/dashboard"];

function isAuthTokenCookie(name: string) {
  return name.startsWith("sb-") && name.includes("auth-token");
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  // Snapshot cookies before getUser(): a lost refresh-token race can clear the
  // in-memory request cookies via setAll. We may need to restore them so the
  // RSC still sees the session the browser actually has.
  const originalCookies = request.cookies.getAll();
  const hadAuthCookie = originalCookies.some((cookie) =>
    isAuthTokenCookie(cookie.name),
  );

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: object }[]) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = protectedRoutes.some((route) =>
    pathname.startsWith(route),
  );

  if (!user && isProtected) {
    // Parallel RSC/prefetch requests often share one about-to-expire session.
    // Supabase rotates refresh tokens: one request wins, the others fail
    // getUser() and would otherwise 307 → /login. Next.js then caches that
    // redirect, so every later click appears to "kick out" a logged-in user.
    if (hadAuthCookie) {
      for (const cookie of originalCookies) {
        request.cookies.set(cookie.name, cookie.value);
      }
      return NextResponse.next({ request });
    }

    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (pathname === "/activer") {
    if (user) {
      await supabase.auth.signOut();
    }
    return supabaseResponse;
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    const redirectResponse = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value);
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
