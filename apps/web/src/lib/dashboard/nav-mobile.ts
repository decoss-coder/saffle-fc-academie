export type MobileTab = {
  id: string;
  label: string;
  href?: string;
  matchPrefixes?: string[];
};

function tabCoversPath(tab: MobileTab, pathname: string): boolean {
  if (tab.id === "home") return pathname === "/dashboard";
  if (tab.id === "plus" || !tab.href) return false;

  const prefixes = tab.matchPrefixes ?? [tab.href];
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isMobileTabActive(tab: MobileTab, pathname: string): boolean {
  if (tab.id === "plus") return false;
  return tabCoversPath(tab, pathname);
}
