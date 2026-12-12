"use client";

import { useActionState } from "react";
import { importPlayers, type ImportState } from "./actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importPlayers, {});
  return (
    <form action={action} className="space-y-4 rounded-2xl border border-green-200 bg-white p-5 shadow-sm">
      <textarea name="csv" required rows={10} placeholder={"nom;prenom;naissance;sexe;equipe;telephone\nKOUASSI;Yao;12/03/2013;M;U12;+2250700000000"} className="w-full rounded-xl border border-green-200 px-3 py-2 font-mono text-xs" />
      <div className="flex gap-3">
        <button name="mode" value="check" disabled={pending} className="rounded-full border border-slate-300 px-5 py-2 text-sm">Vérifier</button>
        <button name="mode" value="import" disabled={pending} className="rounded-full bg-green-800 px-5 py-2 text-sm text-white">Importer les lignes valides</button>
      </div>
      {state.message ? <p className="text-sm text-green-800">{state.message}</p> : null}
      {state.errors?.length ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">{state.errors.slice(0, 50).map((e) => <li key={e}>{e}</li>)}</ul>
      ) : null}
    </form>
  );
}
