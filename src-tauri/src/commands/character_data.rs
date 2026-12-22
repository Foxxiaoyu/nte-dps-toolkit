use nte_dps_tool::core::character_data::CharacterDataError;
use tauri::{State, WebviewWindow};

use crate::{
    contract::{CommandError, character_data::CharacterDataSnapshot},
    state::AppState,
    windows,
};

#[tauri::command]
pub(crate) fn get_character_data_snapshot(
    state: State<'_, AppState>,
    window: WebviewWindow,
) -> Result<CharacterDataSnapshot, CommandError> {
    windows::validate_character_avatar_window(&window)?;
    let projection = state.character_data_snapshot()?;
    Ok(CharacterDataSnapshot::from_projection(projection))
}

impl From<CharacterDataError> for CommandError {
    fn from(error: CharacterDataError) -> Self {
        match error {
            CharacterDataError::InvalidId => CommandError::new(
                "character_id_invalid",
                "Character ID must be a positive integer.",
            ),
            CharacterDataError::TooManyRecords => CommandError::new(
                "character_table_too_large",
                "Character table has too many entries.",
            ),
            CharacterDataError::Read(_)
            | CharacterDataError::Json(_)
            | CharacterDataError::MissingCharacters
            | CharacterDataError::InvalidRecord(_) => {
                log::error!("load Console character data failed");
                CommandError::new(
                    "character_data_load_failed",
                    "Character data could not be loaded.",
                )
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validation_errors_map_to_stable_contract_codes() {
        let invalid_id = CommandError::from(CharacterDataError::InvalidId);
        assert_eq!(invalid_id.code, "character_id_invalid");
        assert_eq!(
            invalid_id.message_key,
            "Character ID must be a positive integer."
        );
    }
}
