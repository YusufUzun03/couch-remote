//! Masaüstü bildirimleri (Linux: notify-send, macOS: osascript). Başlat menüsü kısayolu kavramı yok.
use crate::util::out;
use anyhow::Result;
use std::path::{Path, PathBuf};

pub const AUMID: &str = "CouchRemote.Agent";

pub fn shortcut_path() -> PathBuf {
    crate::util::home().join(".local/share/applications/couchremote.desktop")
}

pub fn set_process_id() {}

pub fn create_shortcut(_exe: &Path) -> Result<()> {
    Ok(())
}

pub fn remove_shortcut() {}

/// Tıklayınca açma (`open`) bu platformlarda desteklenmez
pub fn toast(title: &str, body: &str, _open: Option<&Path>) {
    let (title, body) = (title.to_string(), body.to_string());
    std::thread::spawn(move || {
        let ok = if cfg!(target_os = "macos") {
            let esc = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
            out("osascript", &["-e", &format!("display notification \"{}\" with title \"{}\"", esc(&body), esc(&title))]).is_some()
        } else {
            out("notify-send", &["-a", "CouchRemote", &title, &body]).is_some()
        };
        if !ok {
            crate::log!("Bildirim gösterilemedi (notify-send/osascript yok)");
        }
    });
}
