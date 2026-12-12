import { PLAYER_GROUPS } from "@/lib/players/constants";

/** Valeur spéciale : le coach voit toutes les équipes (ex. directeur sportif). */
export const ALL_TEAMS = "*";

export const COACH_TEAM_OPTIONS = [
  { value: ALL_TEAMS, label: "Toutes les équipes" },
  ...PLAYER_GROUPS.map((g) => ({ value: g.team as string, label: g.label })),
] as const;
