use std::sync::Mutex;

use nte_dps_tool::engine::{
    abyss_data::AbyssRoute,
    model::{TeamDps, TeamDpsExport},
};

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct ImportedTeams {
    pub(crate) upper: Option<TeamDps>,
    pub(crate) middle: Option<TeamDps>,
    pub(crate) lower: Option<TeamDps>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct TeamImportError;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct TeamMutationOutcome {
    pub(crate) changed: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct TeamImportStatus {
    pub(crate) available: bool,
    pub(crate) upper_imported: bool,
    pub(crate) middle_imported: bool,
    pub(crate) lower_imported: bool,
}

#[derive(Default)]
pub(crate) struct TeamImportService {
    state: Mutex<ImportedTeams>,
}

impl TeamImportService {
    pub(crate) fn snapshot(&self) -> Result<ImportedTeams, TeamImportError> {
        self.state
            .lock()
            .map(|teams| teams.clone())
            .map_err(|_| TeamImportError)
    }

    pub(crate) fn status(&self) -> TeamImportStatus {
        match self.snapshot() {
            Ok(teams) => TeamImportStatus {
                available: true,
                upper_imported: teams.upper.is_some(),
                middle_imported: teams.middle.is_some(),
                lower_imported: teams.lower.is_some(),
            },
            Err(_) => TeamImportStatus {
                available: false,
                upper_imported: false,
                middle_imported: false,
                lower_imported: false,
            },
        }
    }

    pub(crate) fn replace_export(
        &self,
        export: TeamDpsExport,
        on_change: impl Fn(),
    ) -> Result<TeamMutationOutcome, TeamImportError> {
        let fallback = export.single;
        let upper = export.upper.or_else(|| fallback.clone());
        let lower = export.lower.or(fallback);
        self.mutate(
            |teams| {
                let middle_changed = export.middle.is_some() && teams.middle != export.middle;
                if teams.upper == upper && teams.lower == lower && !middle_changed {
                    return false;
                }
                teams.upper = upper;
                if export.middle.is_some() {
                    teams.middle = export.middle;
                }
                teams.lower = lower;
                true
            },
            on_change,
        )
    }

    pub(crate) fn replace_route(
        &self,
        route: AbyssRoute,
        team: TeamDps,
        on_change: impl Fn(),
    ) -> Result<TeamMutationOutcome, TeamImportError> {
        self.mutate(
            |teams| {
                let slot = route_slot_mut(teams, route);
                if slot.as_ref() == Some(&team) {
                    return false;
                }
                *slot = Some(team);
                true
            },
            on_change,
        )
    }

    pub(crate) fn clear_route(
        &self,
        route: AbyssRoute,
        on_change: impl Fn(),
    ) -> Result<TeamMutationOutcome, TeamImportError> {
        self.mutate(
            |teams| route_slot_mut(teams, route).take().is_some(),
            on_change,
        )
    }

    pub(crate) fn swap_routes(
        &self,
        first: AbyssRoute,
        second: AbyssRoute,
        on_change: impl Fn(),
    ) -> Result<TeamMutationOutcome, TeamImportError> {
        if first == second {
            return Ok(TeamMutationOutcome { changed: false });
        }
        self.mutate(
            |teams| {
                let first_val = route_slot(teams, first).clone();
                let second_val = route_slot(teams, second).clone();
                if first_val == second_val {
                    return false;
                }
                *route_slot_mut(teams, first) = second_val;
                *route_slot_mut(teams, second) = first_val;
                true
            },
            on_change,
        )
    }

    fn mutate(
        &self,
        update: impl FnOnce(&mut ImportedTeams) -> bool,
        on_change: impl Fn(),
    ) -> Result<TeamMutationOutcome, TeamImportError> {
        let mut teams = self.state.lock().map_err(|_| TeamImportError)?;
        let changed = update(&mut teams);
        if changed {
            on_change();
        }
        Ok(TeamMutationOutcome { changed })
    }
}

fn route_slot(teams: &ImportedTeams, route: AbyssRoute) -> &Option<TeamDps> {
    match route {
        AbyssRoute::First => &teams.upper,
        AbyssRoute::Middle => &teams.middle,
        AbyssRoute::Second => &teams.lower,
    }
}

fn route_slot_mut(teams: &mut ImportedTeams, route: AbyssRoute) -> &mut Option<TeamDps> {
    match route {
        AbyssRoute::First => &mut teams.upper,
        AbyssRoute::Middle => &mut teams.middle,
        AbyssRoute::Second => &mut teams.lower,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;

    fn team(dps: f64) -> TeamDps {
        TeamDps {
            dps,
            members: Vec::new(),
        }
    }

    #[test]
    fn whole_export_replace_is_atomic_and_noop_aware() {
        let service = TeamImportService::default();
        let publications = AtomicUsize::new(0);
        let export = TeamDpsExport {
            version: 1,
            single: None,
            upper: Some(team(10.0)),
            middle: Some(team(15.0)),
            lower: Some(team(20.0)),
        };

        assert!(
            service
                .replace_export(export.clone(), || {
                    assert!(service.state.try_lock().is_err());
                    publications.fetch_add(1, Ordering::AcqRel);
                })
                .expect("replace")
                .changed
        );
        assert!(
            !service
                .replace_export(export, || {})
                .expect("same replace")
                .changed
        );
        assert_eq!(publications.load(Ordering::Acquire), 1);
        let snapshot = service.snapshot().expect("snapshot");
        assert_eq!(snapshot.upper.expect("upper").dps, 10.0);
        assert_eq!(snapshot.middle.expect("middle").dps, 15.0);
        assert_eq!(snapshot.lower.expect("lower").dps, 20.0);
    }

    #[test]
    fn clear_and_swap_report_only_observable_changes() {
        let service = TeamImportService::default();
        assert!(
            !service
                .clear_route(AbyssRoute::First, || {})
                .expect("clear empty")
                .changed
        );
        service
            .replace_route(AbyssRoute::First, team(10.0), || {})
            .expect("replace upper");
        service
            .replace_route(AbyssRoute::Middle, team(15.0), || {})
            .expect("replace middle");
        assert!(
            service
                .swap_routes(AbyssRoute::First, AbyssRoute::Second, || {})
                .expect("swap distinct routes")
                .changed
        );
        assert!(
            service
                .swap_routes(AbyssRoute::Middle, AbyssRoute::Second, || {})
                .expect("swap middle and lower")
                .changed
        );
        let snapshot = service.snapshot().expect("snapshot");
        assert!(snapshot.upper.is_none());
        assert_eq!(snapshot.middle.expect("middle").dps, 10.0);
        assert_eq!(snapshot.lower.expect("lower").dps, 15.0);
    }

    #[test]
    fn replace_export_preserves_middle_route_and_exposes_middle_status() {
        let service = TeamImportService::default();
        service
            .replace_route(AbyssRoute::Middle, team(15.0), || {})
            .expect("replace middle");
        let export = TeamDpsExport {
            version: 1,
            single: None,
            upper: Some(team(10.0)),
            middle: None,
            lower: Some(team(20.0)),
        };

        assert!(
            service
                .replace_export(export, || {})
                .expect("replace 2-half export")
                .changed
        );
        let snapshot = service.snapshot().expect("snapshot");
        assert_eq!(snapshot.upper.expect("upper").dps, 10.0);
        assert_eq!(snapshot.middle.expect("middle").dps, 15.0);
        assert_eq!(snapshot.lower.expect("lower").dps, 20.0);

        let status = service.status();
        assert!(status.upper_imported);
        assert!(status.middle_imported);
        assert!(status.lower_imported);
    }
}
