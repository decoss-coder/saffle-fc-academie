"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

type ActionRefreshState = {
  success?: string;
  redirectTo?: string;
};

/** Rafraîchit les Server Components après la fin d'une server action. */
export function useActionRefresh(state: ActionRefreshState, pending: boolean) {
  const router = useRouter();
  const wasPending = useRef(false);

  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }

    if (!wasPending.current) return;
    wasPending.current = false;

    if (state.redirectTo) {
      router.push(state.redirectTo);
    }

    if (state.success || state.redirectTo) {
      router.refresh();
    }
  }, [pending, state.redirectTo, state.success, router]);
}
