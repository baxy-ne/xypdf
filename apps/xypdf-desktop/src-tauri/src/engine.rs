//! The engine behind the window: one headless [`Automation`] session that every tool call and
//! page render goes through. Calls run on the blocking pool, so a slow document never stalls the
//! window's event loop.

use std::sync::{Arc, Mutex, MutexGuard};

use serde_json::{Value, json};
use tauri::State;
use tauri::ipc::Response;
use xypdf_automation::{Automation, Content};

/// The session, shared by the commands.
#[derive(Clone, Default)]
pub struct Engine(Arc<Mutex<Automation>>);

impl Engine {
    fn lock(&self) -> Result<MutexGuard<'_, Automation>, String> {
        // A panic while the lock was held leaves the session usable: every tool keeps its own
        // document state consistent, so recover the guard instead of failing every later call.
        Ok(self.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner))
    }
}

/// Runs `f` on the session on the blocking pool.
async fn with_engine<T: Send + 'static>(engine: &Engine, f: impl FnOnce(&mut Automation) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let engine = engine.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut session = engine.lock()?;
        f(&mut session)
    })
    .await
    .map_err(|e| format!("engine task failed: {e}"))?
}

/// A tool's result part as JSON for the frontend. PNG parts carry their size only: the window
/// draws pages through [`render_page`], and no tool it calls needs the encoded image back.
fn content_json(part: Content) -> Value {
    match part {
        Content::Json(value) => json!({ "type": "json", "value": value }),
        Content::Png { width, height, .. } => json!({ "type": "png", "width": width, "height": height }),
    }
}

/// Runs the engine tool `name` (see `xypdf-cli tools`) with JSON `args`.
#[tauri::command]
pub async fn tool(engine: State<'_, Engine>, name: String, args: Value) -> Result<Vec<Value>, String> {
    with_engine(&engine, move |session| {
        let parts = session.call(&name, &args).map_err(|e| e.to_string())?;
        Ok(parts.into_iter().map(content_json).collect())
    })
    .await
}

/// The tool table: names, titles, descriptions, flags and argument JSON Schemas.
#[tauri::command]
pub fn tools() -> Vec<Value> {
    xypdf_automation::tools()
        .iter()
        .map(|t| json!({ "name": t.name, "title": t.title, "description": t.description, "readOnly": t.read_only, "destructive": t.destructive, "schema": t.input_schema }))
        .collect()
}

/// Page `page` (1-based) of document `doc` at `scale` pixels per point, as raw bytes: width and
/// height as little-endian `u32`, then straight (not premultiplied) RGBA rows, ready for a
/// canvas `ImageData`. `tile` [x, y, width, height] (device pixels at `scale`) renders only that
/// region, for deep zoom; `preview` is the faster low-detail render for thumbnails.
#[tauri::command]
pub async fn render_page(
    engine: State<'_, Engine>,
    doc: u64,
    page: usize,
    scale: f32,
    tile: Option<[u32; 4]>,
    preview: Option<bool>,
) -> Result<Response, String> {
    let tile = tile.map(|[x, y, w, h]| (x, y, w, h));
    let preview = preview.unwrap_or(false);
    let (width, height, pixels) =
        with_engine(&engine, move |session| session.render_region(doc, page, scale, tile, preview).map_err(|e| e.to_string())).await?;
    let mut out = Vec::with_capacity(pixels.len().saturating_add(8));
    out.extend_from_slice(&width.to_le_bytes());
    out.extend_from_slice(&height.to_le_bytes());
    out.extend_from_slice(&pixels);
    unpremultiply(out.get_mut(8..).unwrap_or_default());
    Ok(Response::new(out))
}

/// The glyphs of page `page` (1-based), for text selection, copy and markup: `text[i]` is glyph
/// i's text, `boxes[4i..4i+4]` its box in points from the top-left of the page, `line[i]` its
/// line (reading order) and `space[i]` whether a word break comes before it on its line.
#[tauri::command]
pub async fn page_text(engine: State<'_, Engine>, doc: u64, page: usize) -> Result<Value, String> {
    let text = with_engine(&engine, move |session| session.page_glyphs(doc, page).map_err(|e| e.to_string())).await?;
    let round = |v: f32| (f64::from(v) * 100.0).round() / 100.0;
    let boxes: Vec<f64> = text.glyphs.iter().flat_map(|g| g.rect.map(round)).collect();
    let chars: Vec<&str> = text.glyphs.iter().map(|g| g.text.as_str()).collect();
    Ok(json!({ "text": chars, "boxes": boxes, "line": text.line_of, "space": text.space_before }))
}

/// Premultiplied RGBA → straight RGBA, in place (canvas `ImageData` is straight).
fn unpremultiply(rgba: &mut [u8]) {
    for [r, g, b, a] in rgba.as_chunks_mut::<4>().0 {
        let alpha = *a;
        if alpha != 0 && alpha != 255 {
            for c in [r, g, b] {
                *c = ((u16::from(*c) * 255 + u16::from(alpha) / 2) / u16::from(alpha)).min(255) as u8;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::unpremultiply;

    #[test]
    fn half_transparent_pixels_get_their_colour_back() {
        let mut px = [64, 32, 0, 128, 10, 20, 30, 255, 0, 0, 0, 0];
        unpremultiply(&mut px);
        assert!(px[0] > 120 && px[1] > 60, "colour is scaled up by the alpha: {px:?}");
        assert_eq!(&px[4..], &[10, 20, 30, 255, 0, 0, 0, 0], "opaque and empty pixels stay");
    }
}
