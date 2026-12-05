//! Pencere listesi ve eylemler (Linux/X11: xdotool + xprop). macOS: osascript (System Events, süreç başına ilk pencere; küçültülmüş durumu bilinmez). Wayland'de liste boş.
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

const MAC_LIST: &str = "tell application \"System Events\"
set r to \"\"
repeat with p in (every process whose background only is false)
try
set t to name of window 1 of p
on error
set t to \"\"
end try
set r to r & (unix id of p) & tab & (name of p) & tab & t & linefeed
end repeat
return r
end tell";

fn list_mac() -> Vec<Win> {
    let active = crate::context::active_window();
    let me = std::process::id() as u64;
    crate::context::osa(MAC_LIST)
        .unwrap_or_default()
        .lines()
        .filter_map(|l| {
            let mut f = l.splitn(3, '\t');
            let id: u64 = f.next()?.trim().parse().ok()?;
            let (app, title) = (f.next()?.to_string(), f.next().unwrap_or("").trim().to_string());
            (id != me && !title.is_empty()).then(|| Win { id: id as isize, app, title: title.chars().take(160).collect(), active: Some(id) == active, minimized: false })
        })
        .take(MAX_WINDOWS)
        .collect()
}

pub fn list() -> Vec<Win> {
    if cfg!(target_os = "macos") {
        return list_mac();
    }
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
    if cfg!(target_os = "macos") {
        if !list_mac().iter().any(|w| w.id as u64 == id) {
            return false;
        }
        let p = format!("(first process whose unix id is {id})");
        let script = match action {
            "focus" => format!("tell application \"System Events\" to set frontmost of {p} to true"),
            "minimize" => format!("tell application \"System Events\" to set value of attribute \"AXMinimized\" of window 1 of {p} to true"),
            "close" => format!("tell application \"System Events\" to click button 1 of window 1 of {p}"),
            _ => return false,
        };
        return crate::context::osa(&script).is_some();
    }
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
