use std::{
    cell::RefCell,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering},
        mpsc::{self, Receiver, Sender},
    },
    thread,
    time::Duration,
};

use windows_sys::Win32::{
    Foundation::{GetLastError, LPARAM, LRESULT, WPARAM},
    System::Threading::GetCurrentThreadId,
    UI::{
        Input::KeyboardAndMouse::{
            GetAsyncKeyState, VK_CONTROL, VK_DELETE, VK_DOWN, VK_END, VK_F1, VK_F2, VK_F3, VK_F4,
            VK_F5, VK_F6, VK_F7, VK_F8, VK_F9, VK_F10, VK_F11, VK_F12, VK_HOME, VK_INSERT, VK_LEFT,
            VK_MENU, VK_NEXT, VK_PRIOR, VK_RIGHT, VK_SHIFT, VK_SPACE, VK_UP,
        },
        WindowsAndMessaging::{
            CallNextHookEx, DispatchMessageW, GetMessageW, KBDLLHOOKSTRUCT, MSG, PM_NOREMOVE,
            PeekMessageW, PostThreadMessageW, SetWindowsHookExW, TranslateMessage,
            UnhookWindowsHookEx, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_QUIT, WM_SYSKEYDOWN,
            WM_SYSKEYUP,
        },
    },
};

use crate::storage::config::{GlobalHotkeyAction, GlobalHotkeys, HotkeyBinding, HotkeyKey};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PassthroughHotkeyEvent {
    Toggle,
    GlobalAction(GlobalHotkeyAction),
    HookInstalled,
    HookInstallFailed { error: u32 },
}

const GLOBAL_ACTION_SLOTS: [GlobalHotkeyAction; 4] = [
    GlobalHotkeyAction::ToggleCapture,
    GlobalHotkeyAction::ResetSession,
    GlobalHotkeyAction::ToggleHud,
    GlobalHotkeyAction::NewRound,
];

static CONFIGURED_BINDING: AtomicU32 = AtomicU32::new(VK_HOME as u32);
static CONFIGURED_KEY_DOWN: AtomicBool = AtomicBool::new(false);
static GLOBAL_KEY_DOWN: AtomicU64 = AtomicU64::new(0);
static GLOBAL_HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(false);
static GLOBAL_BINDINGS: [AtomicU32; 4] = [const { AtomicU32::new(0) }; 4];

thread_local! {
    static HOOK_SENDER: RefCell<Option<Sender<PassthroughHotkeyEvent>>> = const { RefCell::new(None) };
}

fn reset_pressed_key_state() {
    CONFIGURED_KEY_DOWN.store(false, Ordering::Release);
    GLOBAL_KEY_DOWN.store(0, Ordering::Release);
}

fn hotkey_virtual_key(key: HotkeyKey) -> u32 {
    match key {
        HotkeyKey::A => 0x41,
        HotkeyKey::B => 0x42,
        HotkeyKey::C => 0x43,
        HotkeyKey::D => 0x44,
        HotkeyKey::E => 0x45,
        HotkeyKey::F => 0x46,
        HotkeyKey::G => 0x47,
        HotkeyKey::H => 0x48,
        HotkeyKey::I => 0x49,
        HotkeyKey::J => 0x4A,
        HotkeyKey::K => 0x4B,
        HotkeyKey::L => 0x4C,
        HotkeyKey::M => 0x4D,
        HotkeyKey::N => 0x4E,
        HotkeyKey::O => 0x4F,
        HotkeyKey::P => 0x50,
        HotkeyKey::Q => 0x51,
        HotkeyKey::R => 0x52,
        HotkeyKey::S => 0x53,
        HotkeyKey::T => 0x54,
        HotkeyKey::U => 0x55,
        HotkeyKey::V => 0x56,
        HotkeyKey::W => 0x57,
        HotkeyKey::X => 0x58,
        HotkeyKey::Y => 0x59,
        HotkeyKey::Z => 0x5A,
        HotkeyKey::Digit0 => 0x30,
        HotkeyKey::Digit1 => 0x31,
        HotkeyKey::Digit2 => 0x32,
        HotkeyKey::Digit3 => 0x33,
        HotkeyKey::Digit4 => 0x34,
        HotkeyKey::Digit5 => 0x35,
        HotkeyKey::Digit6 => 0x36,
        HotkeyKey::Digit7 => 0x37,
        HotkeyKey::Digit8 => 0x38,
        HotkeyKey::Digit9 => 0x39,
        HotkeyKey::F1 => VK_F1 as u32,
        HotkeyKey::F2 => VK_F2 as u32,
        HotkeyKey::F3 => VK_F3 as u32,
        HotkeyKey::F4 => VK_F4 as u32,
        HotkeyKey::F5 => VK_F5 as u32,
        HotkeyKey::F6 => VK_F6 as u32,
        HotkeyKey::F7 => VK_F7 as u32,
        HotkeyKey::F8 => VK_F8 as u32,
        HotkeyKey::F9 => VK_F9 as u32,
        HotkeyKey::F10 => VK_F10 as u32,
        HotkeyKey::F11 => VK_F11 as u32,
        HotkeyKey::F12 => VK_F12 as u32,
        HotkeyKey::Home => VK_HOME as u32,
        HotkeyKey::End => VK_END as u32,
        HotkeyKey::Insert => VK_INSERT as u32,
        HotkeyKey::Delete => VK_DELETE as u32,
        HotkeyKey::PageUp => VK_PRIOR as u32,
        HotkeyKey::PageDown => VK_NEXT as u32,
        HotkeyKey::ArrowUp => VK_UP as u32,
        HotkeyKey::ArrowDown => VK_DOWN as u32,
        HotkeyKey::ArrowLeft => VK_LEFT as u32,
        HotkeyKey::ArrowRight => VK_RIGHT as u32,
        HotkeyKey::Space => VK_SPACE as u32,
    }
}

fn global_key_bit(virtual_key: u32) -> Option<u64> {
    let index = match virtual_key {
        0x41..=0x5A => virtual_key - 0x41,
        0x30..=0x39 => 26 + virtual_key - 0x30,
        value if (VK_F1 as u32..=VK_F12 as u32).contains(&value) => 36 + value - VK_F1 as u32,
        value if value == VK_HOME as u32 => 48,
        value if value == VK_END as u32 => 49,
        value if value == VK_INSERT as u32 => 50,
        value if value == VK_DELETE as u32 => 51,
        value if value == VK_PRIOR as u32 => 52,
        value if value == VK_NEXT as u32 => 53,
        value if value == VK_UP as u32 => 54,
        value if value == VK_DOWN as u32 => 55,
        value if value == VK_LEFT as u32 => 56,
        value if value == VK_RIGHT as u32 => 57,
        value if value == VK_SPACE as u32 => 58,
        _ => return None,
    };
    Some(1_u64 << index)
}

fn async_key_down(virtual_key: u32) -> bool {
    // SAFETY: GetAsyncKeyState reads process-independent keyboard state for a valid virtual key.
    unsafe { GetAsyncKeyState(virtual_key as i32) < 0 }
}

const CTRL_BINDING_MASK: u32 = 1 << 16;
const ALT_BINDING_MASK: u32 = 1 << 17;
const SHIFT_BINDING_MASK: u32 = 1 << 18;
const VIRTUAL_KEY_MASK: u32 = 0xFFFF;

fn encode_binding(binding: HotkeyBinding) -> u32 {
    hotkey_virtual_key(binding.key)
        | if binding.ctrl { CTRL_BINDING_MASK } else { 0 }
        | if binding.alt { ALT_BINDING_MASK } else { 0 }
        | if binding.shift { SHIFT_BINDING_MASK } else { 0 }
}

fn encoded_binding_matches(encoded: u32, virtual_key: u32) -> bool {
    encoded != 0
        && (encoded & VIRTUAL_KEY_MASK) == virtual_key
        && (encoded & CTRL_BINDING_MASK != 0) == async_key_down(VK_CONTROL as u32)
        && (encoded & ALT_BINDING_MASK != 0) == async_key_down(VK_MENU as u32)
        && (encoded & SHIFT_BINDING_MASK != 0) == async_key_down(VK_SHIFT as u32)
}

fn store_global_hotkeys(global_hotkeys: GlobalHotkeys) {
    let sanitized = global_hotkeys.sanitized();
    GLOBAL_HOTKEYS_ENABLED.store(false, Ordering::Release);
    for (slot, action) in GLOBAL_BINDINGS.iter().zip(GLOBAL_ACTION_SLOTS) {
        let encoded = sanitized.binding(action).map_or(0, encode_binding);
        slot.store(encoded, Ordering::Release);
    }
    GLOBAL_HOTKEYS_ENABLED.store(sanitized.enabled, Ordering::Release);
}

fn matching_global_action(virtual_key: u32) -> Option<GlobalHotkeyAction> {
    if !GLOBAL_HOTKEYS_ENABLED.load(Ordering::Acquire) {
        return None;
    }
    for (slot, action) in GLOBAL_BINDINGS.iter().zip(GLOBAL_ACTION_SLOTS) {
        let encoded = slot.load(Ordering::Acquire);
        if encoded_binding_matches(encoded, virtual_key) {
            return Some(action);
        }
    }
    None
}

fn send_event(event: PassthroughHotkeyEvent) {
    let _ = HOOK_SENDER.try_with(|cell| {
        if let Ok(guard) = cell.try_borrow()
            && let Some(sender) = guard.as_ref()
        {
            let _ = sender.send(event);
        }
    });
}

// SAFETY: Windows calls this function with the WH_KEYBOARD_LL hook ABI and hook-owned
// parameters. The body is lock-free and panic-free, forwards every event, and only
// dereferences l_param for code >= 0.
unsafe extern "system" fn low_level_keyboard_proc(
    code: i32,
    w_param: WPARAM,
    l_param: LPARAM,
) -> LRESULT {
    if code >= 0 {
        // SAFETY: WH_KEYBOARD_LL provides a valid KBDLLHOOKSTRUCT for code >= 0.
        let keyboard = unsafe { &*(l_param as *const KBDLLHOOKSTRUCT) };
        let message = w_param as u32;
        let pressed = matches!(message, WM_KEYDOWN | WM_SYSKEYDOWN);
        let released = matches!(message, WM_KEYUP | WM_SYSKEYUP);
        let configured_binding = CONFIGURED_BINDING.load(Ordering::Acquire);
        let configured_key = configured_binding & VIRTUAL_KEY_MASK;

        if keyboard.vkCode == configured_key {
            if released {
                CONFIGURED_KEY_DOWN.store(false, Ordering::Release);
            } else if pressed {
                let initial_press = !CONFIGURED_KEY_DOWN.swap(true, Ordering::AcqRel);
                if initial_press && encoded_binding_matches(configured_binding, keyboard.vkCode) {
                    send_event(PassthroughHotkeyEvent::Toggle);
                }
            }
        }

        if let Some(bit) = global_key_bit(keyboard.vkCode) {
            if released {
                GLOBAL_KEY_DOWN.fetch_and(!bit, Ordering::AcqRel);
            } else if pressed {
                let initial_press = GLOBAL_KEY_DOWN.fetch_or(bit, Ordering::AcqRel) & bit == 0;
                if initial_press && let Some(action) = matching_global_action(keyboard.vkCode) {
                    send_event(PassthroughHotkeyEvent::GlobalAction(action));
                }
            }
        }
    }

    // SAFETY: Forwarding the hook parameters exactly as received is required by the API.
    unsafe { CallNextHookEx(std::ptr::null_mut(), code, w_param, l_param) }
}

pub struct PassthroughHotkeyHandle {
    stop: Arc<AtomicBool>,
    worker_thread_id: Arc<AtomicU32>,
    thread: Mutex<Option<thread::JoinHandle<()>>>,
}

impl PassthroughHotkeyHandle {
    pub fn start(
        hotkey: HotkeyBinding,
        global_hotkeys: GlobalHotkeys,
    ) -> Result<(Self, Receiver<PassthroughHotkeyEvent>), String> {
        let (sender, receiver) = mpsc::channel();
        Self::set_configuration(hotkey, global_hotkeys);

        let stop = Arc::new(AtomicBool::new(false));
        let worker_stop = Arc::clone(&stop);
        let worker_thread_id = Arc::new(AtomicU32::new(0));
        let published_thread_id = Arc::clone(&worker_thread_id);
        let worker = thread::Builder::new()
            .name("hud-passthrough-hotkey".to_owned())
            .spawn(move || {
                // SAFETY: MSG is a plain old data Windows structure and zero is a valid initial state.
                let mut message = unsafe { std::mem::zeroed::<MSG>() };
                // Ensure the thread message queue exists before publishing our thread ID
                // so a concurrent `shutdown()` PostThreadMessageW(WM_QUIT) is never lost.
                // SAFETY: `message` points to valid writable storage; PM_NOREMOVE creates the queue.
                unsafe {
                    PeekMessageW(&mut message, std::ptr::null_mut(), 0, 0, PM_NOREMOVE);
                }
                // SAFETY: GetCurrentThreadId has no preconditions or pointer arguments.
                let tid = unsafe { GetCurrentThreadId() };
                published_thread_id.store(tid, Ordering::Release);
                if worker_stop.load(Ordering::Acquire) {
                    return;
                }

                HOOK_SENDER.with(|cell| {
                    *cell.borrow_mut() = Some(sender);
                });

                // SAFETY: Installs a process-local low-level keyboard hook with a static callback.
                let hook = unsafe {
                    SetWindowsHookExW(
                        WH_KEYBOARD_LL,
                        Some(low_level_keyboard_proc),
                        std::ptr::null_mut(),
                        0,
                    )
                };
                if hook.is_null() {
                    // SAFETY: GetLastError reads the calling thread's last Windows error code.
                    let error = unsafe { GetLastError() };
                    send_event(PassthroughHotkeyEvent::HookInstallFailed { error });
                    HOOK_SENDER.with(|cell| {
                        *cell.borrow_mut() = None;
                    });
                    return;
                }
                send_event(PassthroughHotkeyEvent::HookInstalled);

                while !worker_stop.load(Ordering::Acquire) {
                    // Blocking GetMessageW delivers WH_KEYBOARD_LL callbacks immediately with
                    // zero polling latency until shutdown posts WM_QUIT to this thread.
                    // SAFETY: `message` points to valid writable storage owned by this thread.
                    let status = unsafe { GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) };
                    if status <= 0 {
                        break;
                    }
                    // SAFETY: `message` was initialized by GetMessageW on this thread.
                    unsafe {
                        TranslateMessage(&message);
                        DispatchMessageW(&message);
                    }
                }

                // SAFETY: hook was returned by SetWindowsHookExW on this thread and is released once.
                unsafe {
                    UnhookWindowsHookEx(hook);
                }
                HOOK_SENDER.with(|cell| {
                    *cell.borrow_mut() = None;
                });
            })
            .map_err(|error| error.to_string())?;

        Ok((
            Self {
                stop,
                worker_thread_id,
                thread: Mutex::new(Some(worker)),
            },
            receiver,
        ))
    }

    pub fn set_configuration(hotkey: HotkeyBinding, global_hotkeys: GlobalHotkeys) {
        CONFIGURED_BINDING.store(encode_binding(hotkey), Ordering::Release);
        store_global_hotkeys(global_hotkeys);
        reset_pressed_key_state();
    }

    /// Signals the hook thread with `WM_QUIT` and joins it so `UnhookWindowsHookEx`
    /// completes before process exit. Idempotent and safe to call via `&self`.
    pub fn shutdown(&self) {
        self.stop.store(true, Ordering::Release);
        let worker = self.thread.lock().ok().and_then(|mut guard| guard.take());
        let Some(worker) = worker else {
            return;
        };
        while !worker.is_finished() {
            let tid = self.worker_thread_id.load(Ordering::Acquire);
            if tid != 0 {
                // SAFETY: `tid` is the live Win32 thread ID whose message queue was created
                // prior to publication; WM_QUIT wakes its blocking GetMessageW loop.
                if unsafe { PostThreadMessageW(tid, WM_QUIT, 0, 0) } != 0 {
                    break;
                }
            }
            thread::sleep(Duration::from_millis(1));
        }
        let _ = worker.join();
        reset_pressed_key_state();
    }
}

impl Drop for PassthroughHotkeyHandle {
    fn drop(&mut self) {
        self.shutdown();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hotkey_keys_map_to_letters_navigation_and_function_keys() {
        assert_eq!(hotkey_virtual_key(HotkeyKey::A), 0x41);
        assert_eq!(hotkey_virtual_key(HotkeyKey::Digit9), 0x39);
        assert_eq!(hotkey_virtual_key(HotkeyKey::Home), VK_HOME as u32);
        assert_eq!(hotkey_virtual_key(HotkeyKey::F9), VK_F9 as u32);
    }

    #[test]
    fn global_hotkey_keys_map_to_the_windows_function_key_range() {
        assert_eq!(hotkey_virtual_key(HotkeyKey::F1), VK_F1 as u32);
        assert_eq!(hotkey_virtual_key(HotkeyKey::F12), VK_F12 as u32);
        assert_eq!(global_key_bit(VK_F1 as u32), Some(1_u64 << 36));
        assert_eq!(global_key_bit(VK_F12 as u32), Some(1_u64 << 47));
    }

    #[test]
    fn passthrough_binding_encoding_preserves_key_and_modifiers() {
        let encoded = encode_binding(HotkeyBinding::new(true, false, true, HotkeyKey::Insert));
        assert_eq!(encoded & VIRTUAL_KEY_MASK, VK_INSERT as u32);
        assert_ne!(encoded & CTRL_BINDING_MASK, 0);
        assert_eq!(encoded & ALT_BINDING_MASK, 0);
        assert_ne!(encoded & SHIFT_BINDING_MASK, 0);
    }

    #[test]
    fn start_and_shutdown_stops_blocking_hook_loop_cleanly() {
        let (handle, receiver) = PassthroughHotkeyHandle::start(
            HotkeyBinding::new(false, false, false, HotkeyKey::Home),
            GlobalHotkeys::default(),
        )
        .expect("hook thread should start");
        let first = receiver
            .recv_timeout(Duration::from_secs(2))
            .expect("hook thread should report installation status");
        assert!(matches!(
            first,
            PassthroughHotkeyEvent::HookInstalled
                | PassthroughHotkeyEvent::HookInstallFailed { .. }
        ));
        handle.shutdown();
        handle.shutdown();
    }
}
