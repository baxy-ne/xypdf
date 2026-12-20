//! Update checks for the stable and canary channels.
//!
//! Stable reads the manifest of GitHub's "latest" release, which never is a pre-release. Canary
//! passes the manifest of the newest release, canaries included, that the window picked from the
//! GitHub API. Either way the updater verifies every package against the minisign public key in
//! `tauri.conf.json` before installing it, so an endpoint can only offer what we signed; the
//! endpoint is still held to this repository's release downloads.

use serde::Serialize;
use tauri::{Manager, ResourceId, Runtime, Webview};
use tauri_plugin_updater::UpdaterExt;

const RELEASE_DOWNLOADS: &str = "https://github.com/baxy-ne/xypdf/releases/download/";
const STABLE_MANIFEST: &str = "https://github.com/baxy-ne/xypdf/releases/latest/download/latest.json";

/// What `@tauri-apps/plugin-updater`'s `Update` class is built from.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateMetadata {
    rid: ResourceId,
    current_version: String,
    version: String,
    date: Option<String>,
    body: Option<String>,
    raw_json: serde_json::Value,
}

/// The manifest address for `endpoint` (`None`: the stable channel), or why it is refused.
fn manifest_url(endpoint: Option<&str>) -> Result<url::Url, String> {
    let raw = endpoint.unwrap_or(STABLE_MANIFEST);
    let ok = raw == STABLE_MANIFEST
        || raw.strip_prefix(RELEASE_DOWNLOADS).and_then(|rest| rest.strip_suffix("/latest.json")).is_some_and(|tag| {
            tag.starts_with('v') && !tag.is_empty() && tag.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'))
        });
    if !ok {
        return Err(format!("not an xypdf release manifest: {raw}"));
    }
    url::Url::parse(raw).map_err(|e| e.to_string())
}

/// Checks `endpoint` (`None`: stable) for a newer version. Returns its metadata, with the update
/// held in the webview's resource table for the frontend to download and install.
#[tauri::command]
pub async fn check_update<R: Runtime>(webview: Webview<R>, endpoint: Option<String>) -> Result<Option<UpdateMetadata>, String> {
    let url = manifest_url(endpoint.as_deref())?;
    let updater = webview.updater_builder().endpoints(vec![url]).map_err(|e| e.to_string())?.build().map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let date = update.date.and_then(|d| d.format(&time::format_description::well_known::Rfc3339).ok());
    Ok(Some(UpdateMetadata {
        current_version: update.current_version.clone(),
        version: update.version.clone(),
        date,
        body: update.body.clone(),
        raw_json: update.raw_json.clone(),
        rid: webview.resources_table().add(update),
    }))
}

#[cfg(test)]
mod tests {
    use super::manifest_url;

    #[test]
    fn only_this_repositorys_release_manifests_are_checked() {
        assert!(manifest_url(None).is_ok());
        assert!(manifest_url(Some("https://github.com/baxy-ne/xypdf/releases/download/v0.24.0-canary.3/latest.json")).is_ok());
        for bad in [
            "https://github.com/someone/else/releases/download/v1.0.0/latest.json",
            "https://github.com/baxy-ne/xypdf/releases/download/v1.0.0/../../evil/latest.json",
            "https://github.com/baxy-ne/xypdf/releases/download/v1.0.0/other.json",
            "http://github.com/baxy-ne/xypdf/releases/download/v1.0.0/latest.json",
        ] {
            assert!(manifest_url(Some(bad)).is_err(), "{bad}");
        }
    }
}
