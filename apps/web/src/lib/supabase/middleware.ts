import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const protectedRoutes = ["/dashboard"];

function isAuthTokenCookie(name: string) {
  return name.startsWith("sb-") && name.includes("auth-token");
}

function isSessionWipe(
  cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[],
) {
  const authCookies = cookiesToSet.filter((cookie) => isAuthTokenCookie(cookie.name));
  if (authCookies.length === 0) return false;

  const hasWrite = authCookies.some((cookie) => Boolean(cookie.value));
  const hasClear = authCookies.some(
    (cookie) => !cookie.value || cookie.options?.maxAge === 0,
  );

  // A pure wipe clears auth cookies without writing replacements.
  // Token rotation clears old chunks AND writes new ones — allow that.
  return hasClear && !hasWrite;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  let allowSessionWipe = false;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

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
        if (
          !allowSessionWipe &&
          isSessionWipe(
            cookiesToSet as {
              name: string;
              value: string;
              options?: Record<string, unknown>;
            }[],
          )
        ) {
          // Ignore refresh-race SIGNED_OUT wipes so a losing parallel request
          // cannot delete the browser session that another request just refreshed.
          return;
        }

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

  let {
    data: { user },
  } = await supabase.auth.getUser();

  // One retry covers the narrow window where a sibling request rotated the
  // refresh token and Supabase's reuse interval can still return the new pair.
  if (!user && hadAuthCookie) {
    ({
      data: { user },
    } = await supabase.auth.getUser());
  }

  const pathname = request.nextUrl.pathname;
  const isProtected = protectedRoutes.some((route) =>
    pathname.startsWith(route),
  );

  if (!user && isProtected) {
    if (hadAuthCookie) {
      for (const cookie of originalCookies) {
        request.cookies.set(cookie.name, cookie.value);
      }
      // Do not forward any wipe Set-Cookie headers from the failed attempt.
      return NextResponse.next({ request });
    }

    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (pathname === "/activer") {
    if (user) {
      allowSessionWipe = true;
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
