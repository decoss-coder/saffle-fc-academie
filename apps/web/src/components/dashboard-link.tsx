import Link from "next/link";
import type { ComponentProps } from "react";

/**
 * Dashboard navigation must not prefetch. Parallel RSC prefetches against
 * protected routes can race Supabase's single-use refresh token and poison
 * the Next.js router cache with a /login redirect.
 */
export function DashboardLink({
  prefetch = false,
  ...props
}: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={prefetch} />;
}
