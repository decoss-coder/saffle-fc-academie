// Miroir de apps/web/src/lib/dashboard-ui.ts (formatage dates fr-CI)
export function formatRelativeDate(date: string | Date): string {
  const then = new Date(date).getTime();
  const now = Date.now();
  const diffDays = Math.floor((now - then) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "à venir";
  if (diffDays === 0) return "aujourd'hui";
  if (diffDays === 1) return "hier";
  if (diffDays < 7) return `il y a ${diffDays} j`;
  if (diffDays < 30) return `il y a ${Math.floor(diffDays / 7)} sem.`;
  return new Intl.DateTimeFormat("fr-CI", { day: "2-digit", month: "short", year: "numeric" }).format(
    new Date(date),
  );
}

export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat("fr-CI", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat("fr-CI", { day: "2-digit", month: "short", year: "numeric" }).format(
    new Date(date),
  );
}

export function formatMonthLabel(periodMonth: string): string {
  return new Intl.DateTimeFormat("fr-CI", { month: "long", year: "numeric" }).format(new Date(periodMonth));
}
