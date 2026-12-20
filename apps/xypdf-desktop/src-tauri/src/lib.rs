//! xypdf desktop: the Tauri shell. The window is a React app (`apps/xypdf-desktop/src`); every
//! PDF operation goes through the headless engine in [`engine`].

mod engine;
mod files;
mod updates;

use std::path::Path;

use tauri::{Emitter, Manager};

/// The PDF files named on a command line (the file association passes the file as an argument).
fn pdf_args(args: impl IntoIterator<Item = String>) -> Vec<String> {
    args.into_iter().skip(1).filter(|a| !a.starts_with('-') && Path::new(a).extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf"))).collect()
}

/// Files the app was started with, taken once by the window when it is ready.
#[derive(Default)]
struct StartupFiles(std::sync::Mutex<Vec<String>>);

/// The signed-in user's name, the default author of comments (as other PDF editors use).
#[tauri::command]
fn user_name() -> String {
    std::env::var("USERNAME").or_else(|_| std::env::var("USER")).unwrap_or_default()
}

#[tauri::command]
fn startup_files(files: tauri::State<'_, StartupFiles>) -> Vec<String> {
    std::mem::take(&mut *files.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner))
}

pub fn run() {
    let startup = StartupFiles(std::sync::Mutex::new(pdf_args(std::env::args())));
    let result = tauri::Builder::default()
        // A second start (double-clicking another PDF) hands its files to the running window.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            let files = pdf_args(argv);
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            if !files.is_empty() {
                let _ = app.emit("open-files", files);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(engine::Engine::default())
        .manage(startup)
        .invoke_handler(tauri::generate_handler![
            engine::tool,
            engine::tools,
            engine::render_page,
            engine::page_text,
            updates::check_update,
            startup_files,
            user_name,
            files::saved_file_write,
            files::saved_file_path,
            files::saved_file_delete
        ])
        .run(tauri::generate_context!());
    if let Err(e) = result {
        eprintln!("xypdf: {e}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::pdf_args;

    #[test]
    fn only_pdf_arguments_after_the_program_are_files() {
        let args = ["xypdf.exe", "--flag", "C:\\Docs\\A.PDF", "notes.txt", "b.pdf"].map(String::from);
        assert_eq!(pdf_args(args), ["C:\\Docs\\A.PDF", "b.pdf"]);
    }
}
