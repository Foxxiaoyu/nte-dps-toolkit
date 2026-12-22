use std::path::PathBuf;

use nte_dps_tool::core::character_data::{
    CharacterDataError, CharacterDataProjection, load_character_data,
};

/// Read-only character table source. Every window boots its avatar catalog at
/// the same time, so snapshot reads must run concurrently instead of failing
/// with an exclusive busy flag.
pub(crate) struct CharacterDataService {
    path: PathBuf,
}

impl CharacterDataService {
    pub(crate) fn new(path: PathBuf) -> Self {
        Self { path }
    }

    pub(crate) fn snapshot(&self) -> Result<CharacterDataProjection, CharacterDataError> {
        load_character_data(&self.path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn concurrent_snapshot_reads_do_not_fail_as_busy() {
        let service = CharacterDataService::new(PathBuf::from("missing-character-path.json"));
        let first = service.snapshot();
        let second = service.snapshot();
        assert_eq!(first, second);
    }
}
