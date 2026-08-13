"use client";

import { useActionState } from "react";
import {
  deleteMyAccount,
  type DeleteAccountState,
} from "@/app/dashboard/compte/actions";

const initial: DeleteAccountState = {};

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteMyAccount, initial);

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-slate-700">
        Cette action est définitive : vous ne pourrez plus vous connecter avec
        ce compte. Votre numéro restera dans le registre du club ; un admin
        pourra vous réactiver plus tard si besoin.
      </p>
      <label className="block text-sm text-green-900">
        Tapez <strong>SUPPRIMER</strong> pour confirmer
        <input
          name="confirm"
          required
          autoComplete="off"
          className="mt-1 w-full rounded-lg border border-red-300 px-3 py-2"
          placeholder="SUPPRIMER"
        />
      </label>
      {state.error ? (
        <p className="text-sm text-red-700">{state.error}</p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-red-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
      >
        {pending ? "Suppression…" : "Supprimer mon compte"}
      </button>
    </form>
  );
}
