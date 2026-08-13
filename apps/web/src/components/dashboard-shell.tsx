import Image from "next/image";
import { CLUB } from "@/lib/club";
import { createClient } from "@/lib/supabase/server";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { DashboardLink } from "@/components/dashboard-link";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { NavIconForHref } from "@/components/nav-icons";
import { SignOutButton } from "@/components/sign-out-button";
import type { BreadcrumbItem } from "@/lib/dashboard-ui";
import {
  getAuthUser,
  isParentRole,
} from "@/lib/auth";
import { getLinkedPlayerIds } from "@/lib/guardians";
import {
  buildMobileNav,
  buildNavItems,
  groupNavItems,
  NAV_GROUP_ORDER,
} from "@/lib/dashboard/nav";

function mobilePageTitle(title: string): string {
  if (!title.startsWith("Bonjour ")) return title;
  const firstName = title.slice("Bonjour ".length).trim().split(/\s+/)[0];
  return firstName ? `Bonjour ${firstName}` : title;
}

type DashboardShellProps = {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  userName: string;
  userRole: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

export async function DashboardShell({
  title,
  subtitle,
  breadcrumbs,
  userName,
  userRole,
  actions,
  children,
}: DashboardShellProps) {
  const supabase = await createClient();
  const user = await getAuthUser();

  let showFamilyNav = isParentRole(userRole);
  if (user && !showFamilyNav) {
    const linkedIds = await getLinkedPlayerIds(supabase, user.id);
    showFamilyNav = linkedIds.length > 0;
  }

  const navItems = buildNavItems(userRole, showFamilyNav);
  const mobileNav = buildMobileNav(userRole, showFamilyNav, navItems);
  const navGroups = groupNavItems(navItems);
  const orderedGroups = NAV_GROUP_ORDER.filter((group) => navGroups[group]?.length);

  return (
    <div className="min-h-full bg-[#f5f7f2] text-slate-950">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 shrink-0 border-r border-[#dce4d4] bg-[#071c16] text-white lg:flex lg:flex-col">
          <div className="border-b border-white/10 px-6 py-6">
            <DashboardLink href="/dashboard" className="flex items-center gap-3">
              <Image
                src={CLUB.assets.logo}
                alt={CLUB.name}
                width={50}
                height={50}
                className="rounded-xl bg-white object-cover ring-1 ring-white/20"
              />
              <div>
                <p className="text-sm font-semibold leading-tight">{CLUB.name}</p>
                <p className="text-xs text-emerald-100/70">{CLUB.city}</p>
              </div>
            </DashboardLink>
          </div>

          <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-6">
            {orderedGroups.map((group) => {
              const items = navGroups[group] ?? [];
              return (
                <div key={group}>
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-100/50">
                    {group}
                  </p>
                  <div className="mt-3 space-y-1">
                    {items.map((item) => (
                      <DashboardLink
                        key={item.href}
                        href={item.href}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-emerald-50/80 transition hover:bg-white/10 hover:text-white"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-emerald-100 ring-1 ring-white/10">
                          <NavIconForHref href={item.href} className="h-4 w-4" />
                        </span>
                        {item.label}
                      </DashboardLink>
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="border-t border-white/10 p-4">
            <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
              <p className="text-sm font-medium">{userName}</p>
              <p className="mt-1 text-xs uppercase tracking-[0.16em] text-emerald-100/60">
                {userRole}
              </p>
              <div className="mt-4 space-y-2">
                <DashboardLink
                  href="/dashboard/compte"
                  className="block w-full rounded-xl border border-white/15 px-3 py-2 text-center text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Mon compte
                </DashboardLink>
                <SignOutButton className="w-full rounded-xl border border-white/15 px-3 py-2 text-sm font-medium text-white transition hover:bg-white/10" />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-[#dce4d4] bg-[#f8faf6]/90 backdrop-blur lg:hidden">
            <div className="relative flex min-h-14 items-center justify-center px-4 py-3">
              <DashboardLink
                href="/dashboard"
                className="text-center text-sm font-semibold tracking-tight text-slate-950"
              >
                {CLUB.shortName} · Académie CI
              </DashboardLink>
              {actions ? (
                <div className="absolute right-4 top-1/2 max-w-[42%] -translate-y-1/2 truncate">
                  {actions}
                </div>
              ) : null}
            </div>
          </header>

          <main className="flex-1 px-4 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8 lg:pb-8">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-950 lg:text-4xl">
                    <span className="lg:hidden">{mobilePageTitle(title)}</span>
                    <span className="hidden lg:inline">{title}</span>
                  </h1>
                  {breadcrumbs && breadcrumbs.length > 0 ? (
                    <div className="hidden lg:block">
                      <DashboardBreadcrumbs items={breadcrumbs} />
                    </div>
                  ) : null}
                  {subtitle ? (
                    <p className="mt-2 hidden max-w-2xl text-sm leading-6 text-slate-600 lg:block lg:text-base">
                      {subtitle}
                    </p>
                  ) : null}
                </div>
                <div className="hidden shrink-0 lg:flex">{actions}</div>
              </div>
              {children}
            </div>
          </main>

          <MobileBottomNav
            tabs={mobileNav.tabs}
            plusItems={mobileNav.plusItems}
            userName={userName}
          />
        </div>
      </div>
    </div>
  );
}
