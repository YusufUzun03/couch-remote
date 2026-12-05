//! Rekabetçi oyunlarda maç kabulü: oyun penceresini bulur, görüntüsünü verir (telefonda bir kez "Kabul et" düğmesi
//! işaretlenir) ve kayıtlı noktaya tıklar. Nokta pencerenin oranı olarak saklanır (0..1), çözünürlük değişse de tutar.
//! Not: Vanguard/VAC gibi koruma yazılımları benzetilmiş tıklamayı engelleyebilir; gerçek maçta denenmeli.
use crate::screenshot::{capture_rect, Shot};
use std::time::Duration;
use windows::core::BOOL;
use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEINPUT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetCursorPos, GetForegroundWindow, GetWindowRect, IsIconic, IsWindowVisible, SetCursorPos,
};

/// Oyun kimliği → program adları (küçük harf). LoL ve TFT aynı istemciyi kullanır (ayrı kimlik: ayrı kayıtlı nokta).
const GAMES: [(&str, &[&str]); 4] = [
    ("cs2", &["cs2.exe"]),
    ("valorant", &["valorant-win64-shipping.exe", "valorant.exe", "riotclientux.exe"]),
    ("lol", &["leagueclientux.exe", "leagueclient.exe", "leagueclientuxrender.exe"]),
    ("tft", &["leagueclientux.exe", "leagueclient.exe", "leagueclientuxrender.exe"]), // aynı istemci, kabul butonu başka yerde olabilir: ayrı nokta
];

const MIN_SIDE: i32 = 300; // küçük yardımcı pencereleri ele

fn rect_of(h: HWND) -> Option<(i32, i32, i32, i32)> {
    let mut r = RECT::default();
    unsafe { GetWindowRect(h, &mut r).ok()? };
    let (w, hh) = (r.right - r.left, r.bottom - r.top);
    (w >= MIN_SIDE && hh >= MIN_SIDE).then_some((r.left, r.top, w, hh))
}

/// `exes` programlarından birine ait en büyük görünür pencere
fn find_by_exe(exes: &[&str]) -> Option<HWND> {
    struct Ctx<'a> {
        exes: &'a [&'a str],
        best: Option<(i64, HWND)>,
    }
    unsafe extern "system" fn each(h: HWND, lparam: LPARAM) -> BOOL {
        let c = unsafe { &mut *(lparam.0 as *mut Ctx) };
        // simge durumundaki pencerenin ölçüsü küçük çıkar: ona geniş alan say, öne gelince gerçek ölçü alınır
        let iconic = unsafe { IsIconic(h) }.as_bool();
        let size = if iconic { Some((0, 0, 1920, 1080)) } else { rect_of(h) };
        if unsafe { IsWindowVisible(h) }.as_bool()
            && let Some((_, _, w, hh)) = size
        {
            let area = w as i64 * hh as i64;
            if c.best.is_none_or(|(a, _)| area > a) && c.exes.contains(&crate::context::exe_of(h).as_str()) {
                c.best = Some((area, h));
            }
        }
        BOOL(1)
    }
    let mut c = Ctx { exes, best: None };
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut c as *mut Ctx as isize));
    }
    c.best.map(|(_, h)| h)
}

/// "fg" = şu an öndeki pencere (listede olmayan oyunlar için varsayılan ekran)
fn find(game: &str) -> Option<HWND> {
    if game == "fg" {
        let h = unsafe { GetForegroundWindow() };
        return (!h.is_invalid() && crate::context::exe_of(h) != "couch-agent.exe" && rect_of(h).is_some()).then_some(h);
    }
    find_by_exe(GAMES.iter().find(|(id, _)| *id == game)?.1)
}

/// Şu an açık olan bilinen oyunlar
pub fn running() -> Vec<&'static str> {
    GAMES.iter().filter(|(_, exes)| find_by_exe(exes).is_some()).map(|(id, _)| *id).collect()
}

fn focus(h: HWND) {
    if unsafe { IsIconic(h) }.as_bool() || unsafe { GetForegroundWindow() } != h {
        crate::context::bring_to_front(h);
        std::thread::sleep(Duration::from_millis(250));
    }
}

/// Oyun penceresinin görüntüsü (önce öne getirilir; ekran yakalama üstteki pikselleri alır)
pub fn shot(game: &str) -> Option<Shot> {
    let h = find(game)?;
    focus(h);
    let (x, y, w, hh) = rect_of(h)?;
    capture_rect(x, y, w, hh)
}

/// Pencere dikdörtgeni ve orandan ekran noktası
pub fn point(rect: (i32, i32, i32, i32), fx: f64, fy: f64) -> (i32, i32) {
    let (x, y, w, h) = rect;
    (x + (fx.clamp(0.0, 1.0) * (w - 1) as f64).round() as i32, y + (fy.clamp(0.0, 1.0) * (h - 1) as f64).round() as i32)
}

fn click() {
    let mk = |f| INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: 0, dwFlags: f, time: 0, dwExtraInfo: 0 } } };
    unsafe { SendInput(&[mk(MOUSEEVENTF_LEFTDOWN)], std::mem::size_of::<INPUT>() as i32) };
    std::thread::sleep(Duration::from_millis(50));
    unsafe { SendInput(&[mk(MOUSEEVENTF_LEFTUP)], std::mem::size_of::<INPUT>() as i32) };
}

/// Pencerenin noktalarına sırayla tıklar (Valorant: ajan, sonra Kilitle), imleci eski yerine döndürür
pub fn accept(game: &str, pts: &[(f64, f64)]) -> Result<(), &'static str> {
    let h = find(game).ok_or("Oyun penceresi bulunamadı")?;
    focus(h);
    let rect = rect_of(h).ok_or("Oyun penceresi bulunamadı")?;
    let mut old = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut old);
    }
    let mut res = Ok(());
    for (i, &(fx, fy)) in pts.iter().enumerate() {
        if i > 0 {
            std::thread::sleep(Duration::from_millis(450));
        }
        let (px, py) = point(rect, fx, fy);
        if unsafe { SetCursorPos(px, py) }.is_err() {
            res = Err("İmleç taşınamadı");
            break;
        }
        std::thread::sleep(Duration::from_millis(40));
        click();
    }
    std::thread::sleep(Duration::from_millis(60));
    unsafe {
        let _ = SetCursorPos(old.x, old.y);
    }
    res
}

#[cfg(test)]
mod tests {
    use super::point;

    #[test]
    fn point_maps_fractions_and_clamps() {
        let r = (100, 50, 1001, 501);
        assert_eq!(point(r, 0.0, 0.0), (100, 50));
        assert_eq!(point(r, 1.0, 1.0), (1100, 550));
        assert_eq!(point(r, 0.5, 0.5), (600, 300));
        assert_eq!(point(r, -3.0, 9.0), (100, 550));
    }
}
