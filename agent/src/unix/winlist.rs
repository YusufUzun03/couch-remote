//! Pencere listesi ve eylemler (Linux/X11: xdotool + xprop). macOS ve Wayland'de liste boş.
use crate::util::out;
use serde_json::{json, Value};

const MAX_WINDOWS: usize = 60;

pub struct Win {
    pub id: isize,
    pub app: String,
    pub title: String,
    pub active: bool,
    pub minimized: bool,
}

fn ids() -> Vec<u64> {
    out("xdotool", &["search", "--onlyvisible", "--name", "."]).unwrap_or_default().lines().filter_map(|l| l.trim().parse().ok()).collect()
}

fn minimized(id: u64) -> bool {
    out("xprop", &["-id", &id.to_string(), "_NET_WM_STATE"]).is_some_and(|s| s.contains("_NET_WM_STATE_HIDDEN"))
}

pub fn list() -> Vec<Win> {
    let active = crate::context::active_window();
    ids()
        .into_iter()
        .filter_map(|id| {
            let title = crate::context::title_of(id);
            let exe = crate::context::exe_of(id);
            if title.is_empty() || exe == "couch-agent" {
                return None;
            }
            let app = crate::audio::pretty_name(&exe);
            Some(Win { id: id as isize, app, title: title.chars().take(160).collect(), active: Some(id) == active, minimized: minimized(id) })
        })
        .take(MAX_WINDOWS)
        .collect()
}

pub fn to_json(list: &[Win]) -> Value {
    json!({ "type": "windows", "windows": list.iter().map(|w| json!({ "id": w.id, "app": w.app, "title": w.title, "active": w.active, "minimized": w.minimized })).collect::<Vec<_>>() })
}

/// focus | minimize | close. Kimlik güncel listede yoksa false
pub fn act(id: isize, action: &str) -> bool {
    let id = id as u64;
    if !ids().contains(&id) {
        return false;
    }
    let s = id.to_string();
    let verb = match action {
        "focus" => "windowactivate",
        "minimize" => "windowminimize",
        "close" => "windowclose",
        _ => return false,
    };
    out("xdotool", &[verb, &s]).is_some()
}
