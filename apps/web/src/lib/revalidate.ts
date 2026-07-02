import { revalidatePath } from "next/cache";

/** Invalide le cache du dashboard et des routes concernées après une mutation. */
export function revalidateDashboard(...paths: string[]) {
  revalidatePath("/dashboard", "layout");

  const seen = new Set<string>();
  for (const path of paths) {
    if (!path || seen.has(path)) continue;
    seen.add(path);
    revalidatePath(path);
  }
}
