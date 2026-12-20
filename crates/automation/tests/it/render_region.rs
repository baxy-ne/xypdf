//! `render_region` draws a tile exactly as the same region of the whole page, so a viewer can
//! render only what is in view at a deep zoom.

use serde_json::json;
use xypdf_automation::{Automation, Content};
use xypdf_engine::Session;

#[test]
fn a_tile_is_the_same_pixels_as_that_region_of_the_whole_page() {
    let dir = tempfile::tempdir().unwrap();
    let session = Session::new();
    let bytes = session.create_from_text("t", "Tiles draw the page piece by piece.").unwrap();
    std::fs::write(dir.path().join("a.pdf"), bytes.as_slice()).unwrap();
    let mut auto = Automation::new().with_root(dir.path()).unwrap();
    let Content::Json(opened) = auto.call("doc_open", &json!({ "path": "a.pdf" })).unwrap().remove(0) else { panic!("JSON expected") };
    let doc = opened["doc"].as_u64().unwrap();

    let scale = 2.0;
    let (w, _, page) = auto.render_pixels(doc, 1, scale).unwrap();
    let (x, y, tw, th) = (60, 90, 200, 120);
    let (rw, rh, tile) = auto.render_region(doc, 1, scale, Some((x, y, tw, th)), false).unwrap();
    assert_eq!((rw, rh), (tw, th));
    let row = |buf: &[u8], stride: u32, cx: u32, cy: u32| {
        let at = ((cy * stride + cx) * 4) as usize;
        buf[at..at + (tw as usize) * 4].to_vec()
    };
    for r in 0..th {
        assert_eq!(row(&tile, tw, 0, r), row(&page, w, x, y + r), "row {r}");
    }
    assert!(page.iter().any(|&b| b < 200), "the page has ink to compare");
    assert!(auto.render_region(doc, 1, scale, Some((0, 0, 0, 10)), false).is_err(), "an empty tile is refused");
}
