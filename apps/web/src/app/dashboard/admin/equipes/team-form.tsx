"use client";

import { useActionState } from "react";
import { useActionRefresh } from "@/lib/use-action-refresh";
import { COACH_TEAM_OPTIONS } from "@/lib/teams";
import { saveCoachTeams, type TeamAssignmentState } from "./actions";

const initialState: TeamAssignmentState = {};

export function CoachTeamForm({
  coachId,
  coachName,
  currentTeams,
}: {
  coachId: string;
  coachName: string;
  currentTeams: string[];
}) {
  const [state, formAction, pending] = useActionState(saveCoachTeams, initialState);
  useActionRefresh(state, pending);

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-green-200 bg-white p-5 shadow-sm"
    >
      <input type="hidden" name="coach_user_id" value={coachId} />
      <p className="font-semibold text-green-900">{coachName}</p>
      <fieldset className="mt-3 flex flex-wrap gap-4">
        <legend className="sr-only">Équipes de {coachName}</legend>
        {COACH_TEAM_OPTIONS.map((option) => (
          <label key={option.value} className="flex items-center gap-2 text-sm text-green-900">
            <input
              type="checkbox"
              name="teams"
              value={option.value}
              defaultChecked={currentTeams.includes(option.value)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-green-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Enregistrement…" : "Enregistrer"}
        </button>
        {state.error ? <p className="text-sm text-red-700">{state.error}</p> : null}
        {state.success ? <p className="text-sm text-green-700">{state.success}</p> : null}
      </div>
    </form>
  );
}
