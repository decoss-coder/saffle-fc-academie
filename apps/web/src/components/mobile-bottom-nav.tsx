"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIconForHref } from "@/components/nav-icons";
import { SignOutButton } from "@/components/sign-out-button";
import {
  isMobileTabActive,
  type MobileTab,
} from "@/lib/dashboard/nav-mobile";

type PlusNavItem = { href: string; label: string };

type MobileBottomNavProps = {
  tabs: MobileTab[];
  plusItems: PlusNavItem[];
  userName: string;
};

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <circle cx="6" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="18" cy="12" r="1.8" />
    </svg>
  );
}

export function MobileBottomNav({
  tabs,
  plusItems,
  userName,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const [plusOpen, setPlusOpen] = useState(false);

  useEffect(() => {
    if (!plusOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [plusOpen]);

  const activeFromPath = tabs.find(
    (tab) => tab.id !== "plus" && isMobileTabActive(tab, pathname),
  )?.id;

  return (
    <>
      {plusOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-slate-950/55"
            onClick={() => setPlusOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] flex max-h-[min(82vh,640px)] flex-col rounded-t-2xl border border-[#dce4d4] bg-white">
            <div className="shrink-0 border-b border-[#e3eadf] px-4 pb-3 pt-3">
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300" />
              <div className="flex items-center justify-between">
                <p className="text-lg font-semibold text-slate-950">Plus</p>
                <button
                  type="button"
                  onClick={() => setPlusOpen(false)}
                  className="rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Fermer
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4 pt-3">
              <div className="space-y-2">
              {plusItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={() => setPlusOpen(false)}
                  className="flex items-center gap-3 rounded-xl border border-[#e3eadf] px-4 py-3 text-sm font-medium text-slate-800 hover:bg-[#f5f7f2]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eef4ea] text-[#14532d]">
                    <NavIconForHref href={item.href} className="h-4 w-4" />
                  </span>
                  {item.label}
                </Link>
              ))}
              <div className="rounded-xl border border-[#e3eadf] bg-[#f8faf6] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Mon profil
                </p>
                <p className="mt-1 text-sm font-medium text-slate-900">{userName}</p>
              </div>
              <Link
                href="/dashboard/compte"
                prefetch={false}
                onClick={() => setPlusOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-[#e3eadf] px-4 py-3 text-sm font-medium text-slate-800 hover:bg-[#f5f7f2]"
              >
                Mon compte
              </Link>
              <SignOutButton className="w-full rounded-xl border border-[#e3eadf] bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-[#f5f7f2]" />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-[#dce4d4] bg-[#f8faf6]/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex px-1 pt-1">
          {tabs.map((tab) => {
            const isPlus = tab.id === "plus";
            const isActive = isPlus ? plusOpen : activeFromPath === tab.id;

            if (isPlus) {
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlusOpen((open) => !open)}
                  className="flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-1 px-1 py-2"
                >
                  <PlusIcon
                    className={`h-5 w-5 ${isActive ? "text-[#14532d]" : "text-slate-500"}`}
                  />
                  <span
                    className={`text-[10px] font-medium leading-none ${
                      isActive ? "text-[#14532d]" : "text-slate-500"
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            }

            return (
              <Link
                key={tab.id}
                href={tab.href ?? "/dashboard"}
                prefetch={false}
                onClick={() => setPlusOpen(false)}
                className="flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-1 px-1 py-2"
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    isActive ? "bg-[#14532d]/10 text-[#14532d]" : "text-slate-500"
                  }`}
                >
                  <NavIconForHref
                    href={tab.href ?? "/dashboard"}
                    className="h-4 w-4"
                  />
                </span>
                <span
                  className={`text-[10px] font-medium leading-none ${
                    isActive ? "text-[#14532d]" : "text-slate-500"
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
