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

  return hasClear && !hasWrite;
}

function copyCookies(
  from: NextResponse,
  to: NextResponse,
) {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie);
  });
}

function applyNoStore(response: NextResponse) {
  response.headers.set(
    "Cache-Control",
    "private, no-cache, no-store, must-revalidate, max-age=0",
  );
  response.headers.set("Expires", "0");
  response.headers.set("Pragma", "no-cache");
  return response;
}

async function getUserFromRequest(
  request: NextRequest,
  supabaseUrl: string,
  supabaseAnonKey: string,
  allowSessionWipe: boolean,
) {
  let response = NextResponse.next({ request });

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
          return;
        }

        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { user, response, supabase };
}

export async function updateSession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  const originalCookies = request.cookies.getAll();
  const hadAuthCookie = originalCookies.some((cookie) =>
    isAuthTokenCookie(cookie.name),
  );

  let { user, response } = await getUserFromRequest(
    request,
    supabaseUrl,
    supabaseAnonKey,
    false,
  );

  // Retry with a FRESH client — same-instance retry is useless after
  // _removeSession marks storage keys as removed in memory.
  if (!user && hadAuthCookie) {
    for (const cookie of originalCookies) {
      request.cookies.set(cookie.name, cookie.value);
    }
    ({ user, response } = await getUserFromRequest(
      request,
      supabaseUrl,
      supabaseAnonKey,
      false,
    ));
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
      return applyNoStore(NextResponse.next({ request }));
    }

    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return applyNoStore(NextResponse.redirect(url));
  }

  if (pathname === "/activer") {
    if (user) {
      const signedOut = await getUserFromRequest(
        request,
        supabaseUrl,
        supabaseAnonKey,
        true,
      );
      await signedOut.supabase.auth.signOut();
      return applyNoStore(signedOut.response);
    }
    return applyNoStore(response);
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    const redirectResponse = applyNoStore(NextResponse.redirect(url));
    copyCookies(response, redirectResponse);
    return redirectResponse;
  }

  return applyNoStore(response);
}
