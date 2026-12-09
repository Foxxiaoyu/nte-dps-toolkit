pub(crate) mod abyss_values;
pub(crate) mod combat_details;
pub(crate) mod console;
pub(crate) mod hud;
pub(crate) mod island;
pub(crate) mod main_dps;
#[cfg(windows)]
pub(crate) mod passthrough_hotkey;
pub(crate) mod window_position;

use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::{
    contract::{CommandError, island::IslandTone},
    state::AppState,
};

pub(crate) const WINDOW_MOTION_ENTER_EVENT: &str = "desktop-window-motion-enter";

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum OverlayTarget {
    MainDps,
    Hud,
}

fn publish_passthrough_notice(
    app: &AppHandle,
    state: &AppState,
    target: OverlayTarget,
    enabled: bool,
) {
    let hotkey = state.passthrough_hotkey().label().to_owned();
    let (message_key, message_arguments) = match (target, enabled) {
        (OverlayTarget::Hud, true) => (
            "HUD passthrough on; press {} to enter edit mode",
            vec![hotkey],
        ),
        (OverlayTarget::Hud, false) => (
            "HUD edit mode on; press {} to return to game passthrough",
            vec![hotkey],
        ),
        (OverlayTarget::MainDps, true) => {
            ("Mouse passthrough on; press {} to turn off", vec![hotkey])
        }
        (OverlayTarget::MainDps, false) => ("Mouse passthrough off", Vec::new()),
    };
    island::publish_notice_best_effort(
        app,
        state,
        IslandTone::Info,
        message_key,
        message_arguments,
    );
}

fn unlock_all_overlays_passthrough_locked(
    app: &AppHandle,
    state: &AppState,
) -> Result<(), CommandError> {
    let main_result = app
        .get_webview_window(main_dps::MAIN_DPS_WINDOW_LABEL)
        .map(|window| main_dps::apply_passthrough_locked(&window, state, false));
    let hud_window = app.get_webview_window(hud::HUD_WINDOW_LABEL);
    let hud_result = hud_window
        .as_ref()
        .map(|window| hud::apply_passthrough_locked(window, false));

    let first_error = main_result
        .and_then(Result::err)
        .or_else(|| hud_result.and_then(Result::err));
    state.set_passthrough(false);
    if let Some(window) = hud_window.as_ref()
        && hud::sync_content_height(window, state).is_err()
    {
        log::warn!("native HUD height refresh failed while unlocking passthrough");
    }
    match first_error {
        Some(error) => Err(error),
        None => Ok(()),
    }
}

pub(crate) fn unlock_all_overlays_passthrough(
    app: &AppHandle,
    state: &AppState,
) -> Result<(), CommandError> {
    let _transaction = state.lock_passthrough_transaction()?;
    unlock_all_overlays_passthrough_locked(app, state)
}

pub(crate) fn set_main_dps_passthrough(
    app: &AppHandle,
    window: &WebviewWindow,
    state: &AppState,
    enabled: bool,
) -> Result<(), CommandError> {
    {
        let _transaction = state.lock_passthrough_transaction()?;
        if enabled {
            if !state.passthrough_hotkey_ready() {
                return Err(CommandError::passthrough_hotkey_unavailable());
            }
            if let Some(hud_window) = app.get_webview_window(hud::HUD_WINDOW_LABEL) {
                let _ = hud::apply_passthrough_locked(&hud_window, false);
            }
            main_dps::apply_passthrough_locked(window, state, true)?;
            state.set_passthrough(true);
        } else {
            unlock_all_overlays_passthrough_locked(app, state)?;
        }
    }
    publish_passthrough_notice(app, state, OverlayTarget::MainDps, enabled);
    Ok(())
}

pub(crate) fn set_hud_passthrough(
    app: &AppHandle,
    window: &WebviewWindow,
    state: &AppState,
    enabled: bool,
) -> Result<(), CommandError> {
    {
        let _transaction = state.lock_passthrough_transaction()?;
        if enabled {
            if !state.passthrough_hotkey_ready() {
                return Err(CommandError::passthrough_hotkey_unavailable());
            }
            if let Some(main_window) = app.get_webview_window(main_dps::MAIN_DPS_WINDOW_LABEL) {
                let _ = main_dps::apply_passthrough_locked(&main_window, state, false);
            }
            hud::apply_passthrough_locked(window, true)?;
            state.set_passthrough(true);
            if hud::sync_content_height(window, state).is_err() {
                log::warn!("native HUD height refresh failed while enabling passthrough");
            }
        } else {
            unlock_all_overlays_passthrough_locked(app, state)?;
        }
    }
    publish_passthrough_notice(app, state, OverlayTarget::Hud, enabled);
    Ok(())
}

pub(crate) fn toggle_overlay_passthrough(
    app: &AppHandle,
    state: &AppState,
) -> Result<(), CommandError> {
    let (target, enabled) = {
        let _transaction = state.lock_passthrough_transaction()?;
        let hud_window = app.get_webview_window(hud::HUD_WINDOW_LABEL);
        let main_window = app.get_webview_window(main_dps::MAIN_DPS_WINDOW_LABEL);
        let hud_visible = hud_window
            .as_ref()
            .and_then(|window| window.is_visible().ok())
            .unwrap_or(false);

        if state.passthrough() {
            unlock_all_overlays_passthrough_locked(app, state)?;
            let target = if hud_visible {
                OverlayTarget::Hud
            } else {
                OverlayTarget::MainDps
            };
            (target, false)
        } else {
            if !state.passthrough_hotkey_ready() {
                return Err(CommandError::passthrough_hotkey_unavailable());
            }
            if hud_visible {
                let hud_window = hud_window.ok_or_else(CommandError::window_operation_failed)?;
                if let Some(main_window) = main_window.as_ref() {
                    let _ = main_dps::apply_passthrough_locked(main_window, state, false);
                }
                hud::apply_passthrough_locked(&hud_window, true)?;
                state.set_passthrough(true);
                if hud::sync_content_height(&hud_window, state).is_err() {
                    log::warn!("native HUD height refresh failed while toggling passthrough");
                }
                (OverlayTarget::Hud, true)
            } else if let Some(main_window) = main_window.as_ref() {
                if let Some(hud_window) = hud_window.as_ref() {
                    let _ = hud::apply_passthrough_locked(hud_window, false);
                }
                main_dps::apply_passthrough_locked(main_window, state, true)?;
                state.set_passthrough(true);
                (OverlayTarget::MainDps, true)
            } else {
                return Err(CommandError::window_operation_failed());
            }
        }
    };
    publish_passthrough_notice(app, state, target, enabled);
    Ok(())
}

pub(crate) fn show_hud_overlay(
    app: &AppHandle,
    state: &AppState,
    enable_passthrough: bool,
    emit_motion_enter: bool,
) -> Result<(), CommandError> {
    if enable_passthrough && !state.passthrough_hotkey_ready() {
        return Err(CommandError::passthrough_hotkey_unavailable());
    }
    let hud_window = app
        .get_webview_window(hud::HUD_WINDOW_LABEL)
        .ok_or_else(CommandError::window_operation_failed)?;
    let main_window = app.get_webview_window(main_dps::MAIN_DPS_WINDOW_LABEL);
    if enable_passthrough {
        set_hud_passthrough(app, &hud_window, state, true)?;
    } else {
        unlock_all_overlays_passthrough(app, state)?;
    }
    hud_window
        .show()
        .map_err(|_| CommandError::window_operation_failed())?;
    if emit_motion_enter {
        app.emit_to(
            hud::HUD_WINDOW_LABEL,
            WINDOW_MOTION_ENTER_EVENT,
            hud::HUD_WINDOW_LABEL,
        )
        .map_err(|_| CommandError::window_operation_failed())?;
    }
    hud_window
        .unminimize()
        .map_err(|_| CommandError::window_operation_failed())?;
    if !enable_passthrough {
        hud_window
            .set_focus()
            .map_err(|_| CommandError::window_operation_failed())?;
    }
    if let Some(main_window) = main_window.as_ref()
        && let Err(error) = main_window.hide()
    {
        log::error!("hide main DPS window while showing HUD failed: {error}");
        let _ = hud_window.hide();
        return Err(CommandError::window_operation_failed());
    }
    Ok(())
}

pub(crate) fn hide_hud_overlay(app: &AppHandle, state: &AppState) -> Result<(), CommandError> {
    if state.passthrough() {
        unlock_all_overlays_passthrough(app, state)?;
    }
    let hud_window = app
        .get_webview_window(hud::HUD_WINDOW_LABEL)
        .ok_or_else(CommandError::window_operation_failed)?;
    hud_window
        .hide()
        .map_err(|_| CommandError::window_operation_failed())
}

pub(crate) fn show_main_dps_overlay(
    app: &AppHandle,
    state: &AppState,
    emit_motion_enter: bool,
) -> Result<(), CommandError> {
    unlock_all_overlays_passthrough(app, state)?;
    let main_window = app
        .get_webview_window(main_dps::MAIN_DPS_WINDOW_LABEL)
        .ok_or_else(CommandError::window_operation_failed)?;
    main_window
        .show()
        .map_err(|_| CommandError::window_operation_failed())?;
    if emit_motion_enter {
        app.emit_to(
            main_dps::MAIN_DPS_WINDOW_LABEL,
            WINDOW_MOTION_ENTER_EVENT,
            main_dps::MAIN_DPS_WINDOW_LABEL,
        )
        .map_err(|_| CommandError::window_operation_failed())?;
    }
    main_window
        .unminimize()
        .map_err(|_| CommandError::window_operation_failed())?;
    main_window
        .set_focus()
        .map_err(|_| CommandError::window_operation_failed())?;
    if let Some(hud_window) = app.get_webview_window(hud::HUD_WINDOW_LABEL) {
        hud_window
            .hide()
            .map_err(|_| CommandError::window_operation_failed())?;
    }
    Ok(())
}

pub(crate) fn validate_character_avatar_window(window: &WebviewWindow) -> Result<(), CommandError> {
    if is_character_avatar_window_label(window.label()) {
        Ok(())
    } else {
        Err(CommandError::invalid_window())
    }
}

fn is_character_avatar_window_label(label: &str) -> bool {
    matches!(
        label,
        main_dps::MAIN_DPS_WINDOW_LABEL
            | hud::HUD_WINDOW_LABEL
            | console::CONSOLE_WINDOW_LABEL
            | abyss_values::ABYSS_VALUES_WINDOW_LABEL
            | combat_details::CHARACTER_DETAILS_WINDOW_LABEL
            | combat_details::TEAM_DETAILS_WINDOW_LABEL
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn avatar_catalog_is_available_only_to_avatar_consuming_windows() {
        for label in [
            main_dps::MAIN_DPS_WINDOW_LABEL,
            hud::HUD_WINDOW_LABEL,
            console::CONSOLE_WINDOW_LABEL,
            abyss_values::ABYSS_VALUES_WINDOW_LABEL,
            combat_details::CHARACTER_DETAILS_WINDOW_LABEL,
            combat_details::TEAM_DETAILS_WINDOW_LABEL,
        ] {
            assert!(is_character_avatar_window_label(label), "{label}");
        }
        assert!(!is_character_avatar_window_label(
            island::ISLAND_WINDOW_LABEL
        ));
    }
}
