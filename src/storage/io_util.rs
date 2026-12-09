use std::borrow::Cow;
use std::ffi::{OsStr, OsString};
use std::fs::{File, OpenOptions};
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use chrono::Local;

#[cfg(windows)]
use windows_sys::Win32::Storage::FileSystem::{
    MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW,
};

static TEMP_WRITE_SEQUENCE: AtomicU64 = AtomicU64::new(1);

fn file_label(path: &Path) -> Cow<'_, str> {
    path.file_name()
        .map(OsStr::to_string_lossy)
        .unwrap_or(Cow::Borrowed("file"))
}

pub fn atomic_write_text(path: &Path, text: &str) -> Result<(), String> {
    atomic_write_file(path, |writer| {
        writer
            .write_all(text.as_bytes())
            .map_err(|error| error.to_string())
    })
}

pub(crate) fn atomic_write_file<F>(path: &Path, write: F) -> Result<(), String>
where
    F: FnOnce(&mut BufWriter<File>) -> Result<(), String>,
{
    atomic_publish_file(path, true, write)
}

pub(crate) fn atomic_publish_file<F>(
    path: &Path,
    replace_existing: bool,
    write: F,
) -> Result<(), String>
where
    F: FnOnce(&mut BufWriter<File>) -> Result<(), String>,
{
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let temp_path = temporary_write_path(path);
    let result = (|| {
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp_path)
            .map_err(|error| format!("创建临时文件 {} 失败: {error}", file_label(&temp_path)))?;
        let mut writer = BufWriter::new(file);
        write(&mut writer)?;
        writer.flush().map_err(|error| error.to_string())?;
        writer
            .get_ref()
            .sync_all()
            .map_err(|error| error.to_string())?;
        drop(writer);
        publish_file(&temp_path, path, replace_existing)
            .map_err(|error| format!("替换 {} 失败: {error}", file_label(path)))
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&temp_path);
    }
    result
}

fn temporary_write_path(path: &Path) -> PathBuf {
    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    let mut name = OsString::from(".");
    name.push(path.file_name().unwrap_or_else(|| OsStr::new("nte-write")));
    let sequence = TEMP_WRITE_SEQUENCE.fetch_add(1, Ordering::Relaxed);
    name.push(format!(
        ".{}.{}.{sequence}.tmp",
        std::process::id(),
        Local::now().format("%Y%m%d%H%M%S%3f")
    ));
    parent.join(name)
}

#[cfg(windows)]
pub(crate) fn publish_file(
    temp_path: &Path,
    path: &Path,
    replace_existing: bool,
) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;

    let temp_wide = temp_path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect::<Vec<_>>();
    let path_wide = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect::<Vec<_>>();
    let flags = if replace_existing {
        MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH
    } else {
        MOVEFILE_WRITE_THROUGH
    };
    // SAFETY: Both wide strings are NUL-terminated and stay alive for the call.
    let result = unsafe { MoveFileExW(temp_wide.as_ptr(), path_wide.as_ptr(), flags) };
    if result == 0 {
        Err(std::io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(not(windows))]
pub(crate) fn publish_file(
    temp_path: &Path,
    path: &Path,
    replace_existing: bool,
) -> std::io::Result<()> {
    if !replace_existing {
        std::fs::hard_link(temp_path, path)?;
        // The complete destination is already published.
        let _ = std::fs::remove_file(temp_path);
        return Ok(());
    }
    std::fs::rename(temp_path, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn temporary_write_paths_are_unique_within_the_same_millisecond() {
        let target = Path::new("C:/example/private/config.json");
        let first = temporary_write_path(target);
        let second = temporary_write_path(target);
        assert_ne!(first, second);
        assert_eq!(file_label(target), "config.json");
    }

    #[test]
    fn atomic_write_text_succeeds_under_rapid_writes() {
        let dir = std::env::temp_dir().join(format!(
            "nte-io-util-test-{}-{}",
            std::process::id(),
            TEMP_WRITE_SEQUENCE.fetch_add(1, Ordering::Relaxed)
        ));
        let target = dir.join("state.json");
        for index in 0..8 {
            atomic_write_text(&target, &format!("{{\"step\":{index}}}")).unwrap();
        }
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "{\"step\":7}");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
