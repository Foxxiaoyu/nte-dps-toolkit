import { invokeCommand } from "@/lib/tauri/command-error";
import type { AbyssPredictionTeamsSnapshot } from "@/lib/tauri/generated/AbyssPredictionTeamsSnapshot";
import type { AbyssRoute } from "@/lib/tauri/generated/AbyssRoute";
import type { AbyssValuesSnapshot } from "@/lib/tauri/generated/AbyssValuesSnapshot";

const teams = (command: string, arguments_?: Record<string, unknown>) =>
  invokeCommand<AbyssPredictionTeamsSnapshot>(command, arguments_);

export const abyssValuesClient = {
  getSnapshot: () =>
    invokeCommand<AbyssValuesSnapshot>("get_abyss_values_snapshot"),
  importTeam: (route: AbyssRoute, json: string) =>
    teams("import_abyss_prediction_team", { route, json }),
  importCurrentTeam: (route: AbyssRoute) =>
    teams("import_current_abyss_prediction_team", { route }),
  clearTeam: (route: AbyssRoute) =>
    teams("clear_abyss_prediction_team", { route }),
  swapTeams: (first: AbyssRoute, second: AbyssRoute) =>
    teams("swap_abyss_prediction_teams", { first, second }),
};
