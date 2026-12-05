//! Öndeki uygulama profili (Netflix/YouTube/Spotify…). Linux/X11: xdotool + xprop. macOS: osascript (System Events; başlık için Erişilebilirlik izni gerekir). Pencere kimliği macOS'ta süreç kimliğidir.
use crate::util::out;
use crate::events::Events;
use crate::sync::LockExt;
use serde_json::json;
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub type Window = u64;

static MEDIA_WINDOW: Mutex<Option<(Window, &'static str)>> = Mutex::new(None);

pub(crate) fn osa(script: &str) -> Option<String> {
    out("osascript", &["-e", script])
}

fn mac_proc(w: Window) -> String {
    format!("first process whose unix id is {w}")
}

pub(crate) fn active_window() -> Option<Window> {
    if cfg!(target_os = "macos") {
        return osa("tell application \"System Events\" to get unix id of first process whose frontmost is true")?.parse().ok();
    }
    out("xdotool", &["getactivewindow"])?.parse().ok()
}

pub(crate) fn title_of(w: Window) -> String {
    if cfg!(target_os = "macos") {
        return osa(&format!("tell application \"System Events\" to get name of window 1 of ({})", mac_proc(w))).unwrap_or_default();
    }
    out("xdotool", &["getwindowname", &w.to_string()]).unwrap_or_default()
}

/// Program adı küçük harfle (ör. "spotify"); Windows'taki ".exe" yok, profil eşlemesi bunu da bilir
pub(crate) fn exe_of(w: Window) -> String {
    if cfg!(target_os = "macos") {
        let comm = out("ps", &["-p", &w.to_string(), "-o", "comm="]).unwrap_or_default();
        return comm.rsplit('/').next().unwrap_or("").trim().to_lowercase();
    }
    let pid = out("xdotool", &["getwindowpid", &w.to_string()]).unwrap_or_default();
    std::fs::read_to_string(format!("/proc/{pid}/comm")).unwrap_or_default().trim().to_lowercase()
}

pub fn profile(title: &str, exe: &str) -> &'static str {
    match exe {
        "spotify" => return "spotify",
        "vlc" => return "vlc",
        _ => {}
    }
    let t = title.to_lowercase();
    for (needle, id) in [
        ("netflix", "netflix"), ("youtube music", "ytmusic"), ("youtube", "youtube"), ("prime video", "primevideo"),
        ("disney+", "disneyplus"), ("twitch", "twitch"), ("tabii", "tabii"), ("exxen", "exxen"), ("spotify", "spotify"),
    ] {
        if t.contains(needle) {
            return id;
        }
    }
    "none"
}

fn window_profile(w: Window) -> &'static str {
    profile(&title_of(w), &exe_of(w))
}

pub fn foreground_profile() -> &'static str {
    active_window().map_or("none", window_profile)
}

pub fn foreground_fullscreen() -> bool {
    if cfg!(target_os = "macos") {
        return active_window().and_then(|w| osa(&format!("tell application \"System Events\" to get value of attribute \"AXFullScreen\" of window 1 of ({})", mac_proc(w)))).is_some_and(|v| v == "true");
    }
    active_window().is_some_and(|w| out("xprop", &["-id", &w.to_string(), "_NET_WM_STATE"]).is_some_and(|s| s.contains("_NET_WM_STATE_FULLSCREEN")))
}

pub fn start(events: Arc<Events>) {
    std::thread::Builder::new()
        .name("ondeki-uygulama".into())
        .spawn(move || {
            let mut last = ("", false);
            loop {
                let w = active_window();
                let p = w.map_or("none", window_profile);
                if let (Some(w), true) = (w, p != "none") {
                    *MEDIA_WINDOW.lk() = Some((w, p));
                }
                let fullscreen = p != "none" && foreground_fullscreen();
                if (p, fullscreen) != last {
                    last = (p, fullscreen);
                    events.publish("context", json!({ "profile": p, "fullscreen": fullscreen }));
                }
                std::thread::sleep(Duration::from_millis(if events.subscribers() > 0 { 700 } else { 3000 }));
            }
        })
        .expect("öndeki uygulama thread'i");
}

pub fn bring_to_front(w: Window) {
    if cfg!(target_os = "macos") {
        osa(&format!("tell application \"System Events\" to set frontmost of ({}) to true", mac_proc(w)));
        std::thread::sleep(Duration::from_millis(80));
        return;
    }
    out("xdotool", &["windowactivate", &w.to_string()]);
    std::thread::sleep(Duration::from_millis(80));
}

pub fn focus_media(want: Option<&str>) -> bool {
    let fg = foreground_profile();
    if fg != "none" && want.is_none_or(|w| w == fg) {
        return true;
    }
    let stored = *MEDIA_WINDOW.lk();
    let Some((w, p)) = stored else { return false };
    if want.is_some_and(|x| x != p) || window_profile(w) != p {
        return false;
    }
    bring_to_front(w);
    true
}

pub fn find_window(want: &str) -> Option<Window> {
    if cfg!(target_os = "macos") {
        return crate::winlist::list().into_iter().map(|w| w.id as Window).find(|w| window_profile(*w) == want);
    }
    out("xdotool", &["search", "--onlyvisible", "--name", "."])?.lines().filter_map(|l| l.trim().parse().ok()).find(|w| window_profile(*w) == want)
}
