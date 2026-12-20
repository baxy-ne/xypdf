//! Office documents to PDF through an installed Microsoft Office (Windows only), as Word,
//! Excel and PowerPoint's own "Save as PDF" makes them: the best fidelity there is for these
//! formats. [`super::office_to_pdf`] tries this first and falls back to LibreOffice.
//!
//! `office_ms.ps1` drives the application through its automation interface in a Windows
//! PowerShell child, in a private work folder, with macros force-disabled and the document
//! opened read-only. The run is stopped after the timeout, together with the Office processes it
//! started (an Office application runs as its own COM server, not as the script's child).

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use super::native::{Run, WorkDir, run_limited, taskkill};
use super::{CreateError, MAX_PDF, office_extension};

const SCRIPT: &str = include_str!("office_ms.ps1");

/// CREATE_NO_WINDOW: no console window flashes up.
const NO_WINDOW: u32 = 0x0800_0000;

/// The Office application that opens files with extension `ext`, by its script name and COM id.
pub(super) fn application(ext: &str) -> Option<(&'static str, &'static str)> {
    let ext = ext.to_ascii_lowercase();
    match ext.as_str() {
        "doc" | "docx" | "docm" | "dot" | "dotx" | "dotm" | "odt" | "ott" | "rtf" => Some(("Word", "Word.Application")),
        "xls" | "xlsx" | "xlsm" | "xlt" | "xltx" | "xltm" | "ods" | "ots" => Some(("Excel", "Excel.Application")),
        "ppt" | "pptx" | "pptm" | "pot" | "potx" | "potm" | "pps" | "ppsx" | "ppsm" | "odp" | "otp" => Some(("PowerPoint", "PowerPoint.Application")),
        _ => None,
    }
}

/// A Windows system program by its full path under `SystemRoot` when that is a full path; the
/// bare name otherwise, which `Command` looks up in the system folder before the `PATH`.
fn system_program(system_root: Option<OsString>, relative: &str) -> PathBuf {
    match system_root.map(PathBuf::from) {
        Some(root) if root.is_absolute() => root.join(relative),
        _ => PathBuf::from(Path::new(relative).file_name().unwrap_or_default()),
    }
}

/// Whether the COM class `prog_id` is registered, that is, the application is installed.
fn registered(prog_id: &str) -> bool {
    use std::os::windows::process::CommandExt;
    Command::new(system_program(std::env::var_os("SystemRoot"), r"System32\reg.exe"))
        .args(["query", &format!(r"HKCR\{prog_id}\CLSID")])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(NO_WINDOW)
        .status()
        .is_ok_and(|s| s.success())
}

/// Stops the Office processes the script recorded as its own.
fn stop_started(pid_file: &Path) {
    use std::os::windows::process::CommandExt;
    let Ok(text) = std::fs::read_to_string(pid_file) else { return };
    for pid in text.split(',').filter_map(|p| p.trim().parse::<u32>().ok()) {
        let _ = Command::new(taskkill(std::env::var_os("SystemRoot")))
            .args(["/T", "/F", "/PID", &pid.to_string()])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(NO_WINDOW)
            .status();
    }
}

/// Converts with Microsoft Office. `Ok(None)` when no Office application for this kind of file
/// is installed (or it can't be started), so the caller can try LibreOffice.
pub(super) fn convert(name: &str, bytes: &[u8], timeout: Duration) -> Result<Option<Vec<u8>>, CreateError> {
    use std::os::windows::process::CommandExt;
    let failed = |why: String| CreateError::Office(format!("{name}: {why}"));
    let Some(ext) = office_extension(name) else { return Ok(None) };
    let Some((app, prog_id)) = application(ext) else { return Ok(None) };
    if !registered(prog_id) {
        return Ok(None);
    }
    let work = WorkDir::new().map_err(|e| failed(format!("couldn't make a temporary folder: {e}")))?;
    // A fixed input name: the document's own name never reaches the command line or Office.
    let input = work.0.join(format!("document.{ext}"));
    let out_dir = work.0.join("out");
    let output = out_dir.join("document.pdf");
    let script = work.0.join("convert.ps1");
    let pid_file = work.0.join("started.txt");
    // A byte order mark, so Windows PowerShell reads the script as UTF-8.
    let prepared = std::fs::write(&input, bytes)
        .and_then(|()| std::fs::create_dir(&out_dir))
        .and_then(|()| std::fs::write(&script, [b"\xEF\xBB\xBF".as_slice(), SCRIPT.as_bytes()].concat()));
    prepared.map_err(|e| failed(format!("couldn't prepare the conversion: {e}")))?;

    let mut command = Command::new(system_program(std::env::var_os("SystemRoot"), r"System32\WindowsPowerShell\v1.0\powershell.exe"));
    command
        .current_dir(&work.0)
        .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&script)
        .args(["-App", app, "-In"])
        .arg(&input)
        .arg("-Out")
        .arg(&output)
        .arg("-PidFile")
        .arg(&pid_file)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .creation_flags(NO_WINDOW);
    let status = match run_limited(command, timeout, Some((&out_dir, MAX_PDF))) {
        Ok(Run::Exited(status)) => status,
        Ok(Run::TooLarge) => {
            stop_started(&pid_file);
            return Err(failed(format!("the converted PDF is larger than {} MB; {app} was stopped", MAX_PDF / (1024 * 1024))));
        }
        Ok(Run::TimedOut) => {
            stop_started(&pid_file);
            return Err(failed(format!("{app} took longer than {} seconds and was stopped", timeout.as_secs())));
        }
        // PowerShell itself can't run: let LibreOffice try.
        Err(_) => return Ok(None),
    };
    match status.code() {
        Some(0) => {}
        Some(2) => return Ok(None),
        Some(3) => return Err(failed(format!("Microsoft {app} couldn't open it; the file may be damaged or password-protected"))),
        _ => return Err(failed(format!("Microsoft {app} couldn't convert it to PDF ({status})"))),
    }
    let size = std::fs::metadata(&output).map_err(|_| failed(format!("Microsoft {app} didn't produce a PDF")))?.len();
    if size > MAX_PDF {
        return Err(failed(format!("the converted PDF is larger than {} MB", MAX_PDF / (1024 * 1024))));
    }
    let pdf = std::fs::read(&output).map_err(|e| failed(format!("couldn't read the converted PDF: {e}")))?;
    if !pdf.starts_with(b"%PDF-") {
        return Err(failed(format!("Microsoft {app}'s output isn't a PDF")));
    }
    Ok(Some(pdf))
}

#[cfg(test)]
mod tests {
    use super::{application, convert};
    use std::time::Duration;

    #[test]
    fn each_office_format_goes_to_its_application() {
        assert_eq!(application("DOCX").map(|a| a.0), Some("Word"));
        assert_eq!(application("rtf").map(|a| a.0), Some("Word"));
        assert_eq!(application("xlsm").map(|a| a.0), Some("Excel"));
        assert_eq!(application("ods").map(|a| a.0), Some("Excel"));
        assert_eq!(application("ppsx").map(|a| a.0), Some("PowerPoint"));
        assert_eq!(application("pdf"), None);
        // Every extension the converter accepts has an application.
        for ext in super::super::OFFICE_EXTENSIONS {
            assert!(application(ext).is_some(), "{ext}");
        }
    }

    /// Runs where Word is installed (skips elsewhere, as on CI).
    #[test]
    fn word_converts_a_document_when_installed() {
        let rtf = br"{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}\f0\fs24 Quarterly report from Word\par}";
        match convert("Report.rtf", rtf, Duration::from_secs(120)) {
            Ok(Some(pdf)) => assert!(pdf.starts_with(b"%PDF-") && pdf.len() > 500),
            Ok(None) => eprintln!("skipped: Microsoft Word isn't installed"),
            Err(e) => panic!("{e}"),
        }
    }

    /// A password-protected file fails at once instead of waiting for a password prompt.
    #[test]
    fn a_damaged_document_fails_instead_of_hanging() {
        let started = std::time::Instant::now();
        match convert("Broken.docx", b"PK\x03\x04 this is no Word document", Duration::from_secs(120)) {
            Ok(None) => eprintln!("skipped: Microsoft Word isn't installed"),
            Ok(Some(_)) => panic!("a damaged file must not convert"),
            Err(e) => assert!(e.to_string().contains("couldn't open it") || e.to_string().contains("couldn't convert"), "{e}"),
        }
        assert!(started.elapsed() < Duration::from_secs(110), "it must not run into the timeout");
    }
}
