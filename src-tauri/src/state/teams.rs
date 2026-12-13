use nte_dps_tool::engine::abyss_data::AbyssRoute;

use super::*;
use crate::team_import_service::ImportedTeams;

impl AppState {
    pub(crate) fn import_team_data(&self, export: TeamDpsExport) -> Result<bool, TeamImportError> {
        let outcome = self.0.team_import.replace_export(export, || {
            self.publish_settings_effects(SettingsMutationEffects::SETTINGS);
        })?;
        Ok(outcome.changed)
    }

    pub(crate) fn imported_abyss_teams(&self) -> Result<ImportedTeams, TeamImportError> {
        self.0.team_import.snapshot()
    }

    pub(crate) fn import_abyss_team(
        &self,
        export: TeamDpsExport,
        route: AbyssRoute,
    ) -> Result<bool, TeamImportError> {
        let team = match route {
            AbyssRoute::First => export.upper.or(export.single),
            AbyssRoute::Middle => export
                .middle
                .or(export.single)
                .or(export.upper)
                .or(export.lower),
            AbyssRoute::Second => export.lower.or(export.single),
        };
        let Some(team) = team else {
            return Ok(false);
        };
        let _outcome = self.0.team_import.replace_route(route, team, || {
            self.publish_settings_effects(SettingsMutationEffects::SETTINGS);
        })?;
        Ok(true)
    }

    pub(crate) fn import_current_abyss_team(
        &self,
        route: AbyssRoute,
    ) -> Result<bool, TeamOperationError> {
        let Some(team) = self.current_abyss_team(route)? else {
            return Ok(false);
        };
        let _outcome = self
            .0
            .team_import
            .replace_route(route, team, || {
                self.publish_settings_effects(SettingsMutationEffects::SETTINGS);
            })
            .map_err(TeamOperationError::State)?;
        Ok(true)
    }

    pub(crate) fn current_abyss_team_availability(&self) -> Result<[bool; 3], CoreError> {
        let config = self.ui_config();
        let dps_time_mode = self.main_presented_dps_time_mode()?;
        self.with_main_presented_state(|state| {
            let Some(export) = nte_dps_tool::core::team_data::export_team_data(
                state,
                subtract_time_stop_for_state(dps_time_mode, state),
                config.separate_reaction_damage,
                None,
                None,
                None,
            ) else {
                return [false; 3];
            };
            let abyss_active = state.abyss.is_active();
            [
                current_abyss_team_from_export(&export, abyss_active, AbyssRoute::First).is_some(),
                current_abyss_team_from_export(&export, abyss_active, AbyssRoute::Middle).is_some(),
                current_abyss_team_from_export(&export, abyss_active, AbyssRoute::Second).is_some(),
            ]
        })
    }

    fn current_abyss_team(&self, route: AbyssRoute) -> Result<Option<TeamDps>, CoreError> {
        let config = self.ui_config();
        let dps_time_mode = self.main_presented_dps_time_mode()?;
        self.with_main_presented_state(|state| {
            let export = nte_dps_tool::core::team_data::export_team_data(
                state,
                subtract_time_stop_for_state(dps_time_mode, state),
                config.separate_reaction_damage,
                None,
                None,
                None,
            )?;
            current_abyss_team_from_export(&export, state.abyss.is_active(), route)
        })
    }

    pub(crate) fn clear_abyss_team(&self, route: AbyssRoute) -> Result<bool, TeamImportError> {
        let outcome = self.0.team_import.clear_route(route, || {
            self.publish_settings_effects(SettingsMutationEffects::SETTINGS);
        })?;
        Ok(outcome.changed)
    }

    pub(crate) fn swap_abyss_teams(
        &self,
        first: AbyssRoute,
        second: AbyssRoute,
    ) -> Result<bool, TeamImportError> {
        let outcome = self.0.team_import.swap_routes(first, second, || {
            self.publish_settings_effects(SettingsMutationEffects::SETTINGS);
        })?;
        Ok(outcome.changed)
    }

    pub(crate) fn export_team_data(&self) -> Result<Option<TeamDpsExport>, TeamOperationError> {
        let config = self.ui_config();
        let dps_time_mode = self.main_presented_dps_time_mode()?;
        let imported = self
            .0
            .team_import
            .snapshot()
            .map_err(TeamOperationError::State)?;
        Ok(self.with_main_presented_state(|state| {
            nte_dps_tool::core::team_data::export_team_data(
                state,
                subtract_time_stop_for_state(dps_time_mode, state),
                config.separate_reaction_damage,
                imported.upper,
                imported.middle,
                imported.lower,
            )
        })?)
    }
}

fn current_abyss_team_from_export(
    export: &TeamDpsExport,
    abyss_active: bool,
    route: AbyssRoute,
) -> Option<TeamDps> {
    if abyss_active {
        match route {
            AbyssRoute::First => export.upper.clone(),
            AbyssRoute::Middle => export.middle.clone(),
            AbyssRoute::Second => export.lower.clone(),
        }
    } else {
        export.single.clone()
    }
}
