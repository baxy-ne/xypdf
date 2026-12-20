//! Small files the app keeps for the user in its data folder, such as a saved signature image.
//! Names are plain (letters, digits, `-`, `_`, `.`), so nothing outside `saved/` is reached.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

/// The largest file kept (a signature or initials image).
const MAX_BYTES: usize = 8 * 1024 * 1024;

fn valid(name: &str) -> bool {
    !name.is_empty() && name.len() <= 64 && !name.starts_with('.') && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

fn path_of(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    if !valid(name) {
        return Err(format!("invalid file name: {name}"));
    }
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("saved").join(name))
}

/// Writes `bytes` as the kept file `name` and returns its path.
#[tauri::command]
pub fn saved_file_write(app: AppHandle, name: String, bytes: Vec<u8>) -> Result<String, String> {
    if bytes.len() > MAX_BYTES {
        return Err("the file is too large".into());
    }
    let path = path_of(&app, &name)?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

/// The path of the kept file `name`, if there is one.
#[tauri::command]
pub fn saved_file_path(app: AppHandle, name: String) -> Result<Option<String>, String> {
    let path = path_of(&app, &name)?;
    Ok(path.is_file().then(|| path.to_string_lossy().into_owned()))
}

/// Removes the kept file `name` (nothing when there is none).
#[tauri::command]
pub fn saved_file_delete(app: AppHandle, name: String) -> Result<(), String> {
    let path = path_of(&app, &name)?;
    match std::fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::valid;

    #[test]
    fn only_plain_names_are_kept_files() {
        assert!(valid("signature.png") && valid("initials-2.png"));
        for bad in ["", "../x.png", "a/b.png", r"a\b.png", ".hidden", "C:x.png", &"x".repeat(65)] {
            assert!(!valid(bad), "{bad}");
        }
    }
}
