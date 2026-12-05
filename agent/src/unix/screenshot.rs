//! Ekran görüntüsü: harici araç (Linux: grim/scrot/import/gnome-screenshot, macOS: screencapture) → JPEG → küçült.
use crate::util::out;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::{crop_imm, resize, FilterType};
use image::RgbImage;

const MAX_SIDE: u32 = 1920;
const JPEG_QUALITY: u8 = 80;

pub struct Shot {
    pub jpeg: Vec<u8>,
    pub width: u32,
    pub height: u32,
    pub source: (u32, u32),
}

pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

/// Bağlı monitörler (Linux: xrandr; macOS: tek ekran sayılır)
pub fn monitors() -> Vec<Rect> {
    let mut v: Vec<Rect> = out("xrandr", &["--query"])
        .unwrap_or_default()
        .lines()
        .filter(|l| l.contains(" connected"))
        .filter_map(|l| {
            // "HDMI-1 connected primary 1920x1080+1920+0 (...)"
            let geo = l.split_whitespace().find(|t| t.contains('x') && t.contains('+'))?;
            let (size, pos) = geo.split_once('+')?;
            let (w, h) = size.split_once('x')?;
            let (x, y) = pos.split_once('+')?;
            let (x, y): (i32, i32) = (x.parse().ok()?, y.parse().ok()?);
            Some(Rect { left: x, top: y, right: x + w.parse::<i32>().ok()?, bottom: y + h.parse::<i32>().ok()? })
        })
        .collect();
    v.sort_by_key(|r| (r.left, r.top));
    v
}

fn grab(path: &str) -> bool {
    if cfg!(target_os = "macos") {
        return out("screencapture", &["-x", "-t", "jpg", path]).is_some();
    }
    out("grim", &["-t", "jpeg", path]).is_some()
        || out("scrot", &["-o", path]).is_some()
        || out("import", &["-window", "root", path]).is_some()
        || out("gnome-screenshot", &["-f", path]).is_some()
}

pub fn capture(monitor: Option<usize>) -> Option<Shot> {
    let path = std::env::temp_dir().join(format!("couch-shot-{}.jpg", std::process::id()));
    let p = path.to_string_lossy().into_owned();
    let ok = grab(&p);
    let bytes = std::fs::read(&path);
    let _ = std::fs::remove_file(&path);
    if !ok {
        return None;
    }
    let mut img = image::load_from_memory(&bytes.ok()?).ok()?.to_rgb8();
    if let Some(r) = monitor.and_then(|i| monitors().into_iter().nth(i)) {
        let (w, h) = ((r.right - r.left) as u32, (r.bottom - r.top) as u32);
        if r.left >= 0 && r.top >= 0 && r.left as u32 + w <= img.width() && r.top as u32 + h <= img.height() {
            img = crop_imm(&img, r.left as u32, r.top as u32, w, h).to_image();
        }
    }
    let source = (img.width(), img.height());
    let long = img.width().max(img.height());
    if long > MAX_SIDE {
        let k = MAX_SIDE as f32 / long as f32;
        img = resize(&img, ((img.width() as f32 * k).round() as u32).max(1), ((img.height() as f32 * k).round() as u32).max(1), FilterType::Triangle);
    }
    let mut jpeg = Vec::with_capacity(256 * 1024);
    let rgb: &RgbImage = &img;
    JpegEncoder::new_with_quality(&mut jpeg, JPEG_QUALITY).encode_image(rgb).ok()?;
    Some(Shot { jpeg, width: img.width(), height: img.height(), source })
}
