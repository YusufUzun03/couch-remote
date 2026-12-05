//! Linux (PulseAudio/PipeWire, `pactl`) ve macOS (`osascript`) ses denetimi. Aynı olaylar: volume, audio-devices, mixer.
//! macOS'ta yalnız ana ses seviyesi/sessiz; cihaz ve uygulama karıştırıcısı yok.
use crate::events::Events;
use serde_json::{json, Value};
use std::process::Command;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::Duration;

pub enum AudioCmd {
    SetLevel(f32),
    SetMute(bool),
    SetDefault(String),
    SetApp { id: String, level: Option<f32>, mute: Option<bool> },
    Get(Sender<Option<(f32, bool)>>),
    Refresh,
}

#[derive(Clone)]
pub struct Audio {
    tx: Sender<AudioCmd>,
}

fn run(cmd: &str, args: &[&str]) -> Option<String> {
    let o = Command::new(cmd).args(args).output().ok()?;
    o.status.success().then(|| String::from_utf8_lossy(&o.stdout).into_owned())
}

fn pactl(args: &[&str]) -> Option<String> {
    run("pactl", args)
}

fn pactl_json(args: &[&str]) -> Vec<Value> {
    pactl(args).and_then(|s| serde_json::from_str::<Vec<Value>>(&s).ok()).unwrap_or_default()
}

pub(crate) fn pretty_name(stem: &str) -> String {
    match stem.to_lowercase().as_str() {
        "chrome" | "google-chrome" => "Google Chrome".into(),
        "firefox" => "Firefox".into(),
        "spotify" => "Spotify".into(),
        "discord" => "Discord".into(),
        "vlc" => "VLC".into(),
        "steam" => "Steam".into(),
        other => {
            let mut c = other.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        }
    }
}

// ---- ana ses
#[cfg(target_os = "macos")]
fn read_master() -> Option<(f32, bool)> {
    let level: f32 = run("osascript", &["-e", "output volume of (get volume settings)"])?.trim().parse().ok()?;
    let muted = run("osascript", &["-e", "output muted of (get volume settings)"])?.trim() == "true";
    Some((level / 100.0, muted))
}
#[cfg(not(target_os = "macos"))]
fn read_master() -> Option<(f32, bool)> {
    let vol = pactl(&["get-sink-volume", "@DEFAULT_SINK@"])?;
    let pct: f32 = vol.split('/').nth(1)?.trim().trim_end_matches('%').parse().ok()?;
    let muted = pactl(&["get-sink-mute", "@DEFAULT_SINK@"])?.contains("yes");
    Some((pct / 100.0, muted))
}

#[cfg(target_os = "macos")]
fn set_level(l: f32) {
    run("osascript", &["-e", &format!("set volume output volume {}", (l * 100.0).round())]);
}
#[cfg(not(target_os = "macos"))]
fn set_level(l: f32) {
    pactl(&["set-sink-volume", "@DEFAULT_SINK@", &format!("{}%", (l * 100.0).round())]);
}

#[cfg(target_os = "macos")]
fn set_mute(m: bool) {
    run("osascript", &["-e", &format!("set volume output muted {m}")]);
}
#[cfg(not(target_os = "macos"))]
fn set_mute(m: bool) {
    pactl(&["set-sink-mute", "@DEFAULT_SINK@", if m { "1" } else { "0" }]);
}

// ---- cihazlar ve uygulama karıştırıcısı (yalnız Linux)
fn devices() -> Value {
    let default = pactl(&["get-default-sink"]).unwrap_or_default().trim().to_string();
    let list: Vec<Value> = pactl_json(&["-f", "json", "list", "sinks"])
        .iter()
        .filter_map(|s| {
            let name = s["name"].as_str()?;
            Some(json!({ "id": name, "name": s["description"].as_str().unwrap_or(name), "default": name == default }))
        })
        .collect();
    json!({ "devices": list })
}

fn app_name(i: &Value) -> String {
    let p = &i["properties"];
    p["application.name"].as_str().or(p["application.process.binary"].as_str()).map(pretty_name).unwrap_or_else(|| "?".into())
}

fn mixer() -> Value {
    let mut apps: Vec<(String, String, f32, bool, bool)> = Vec::new();
    for i in pactl_json(&["-f", "json", "list", "sink-inputs"]) {
        let name = app_name(&i);
        let id = name.to_lowercase();
        let level = i["volume"].as_object().and_then(|v| v.values().next()).and_then(|c| c["value_percent"].as_str()).and_then(|s| s.trim_end_matches('%').parse::<f32>().ok()).unwrap_or(100.0) / 100.0;
        let muted = i["mute"].as_bool().unwrap_or(false);
        let active = !i["corked"].as_bool().unwrap_or(false);
        match apps.iter_mut().find(|a| a.0 == id) {
            Some(a) => {
                a.2 = a.2.max(level);
                a.3 &= muted;
                a.4 |= active;
            }
            None => apps.push((id, name, level, muted, active)),
        }
    }
    apps.sort_by_key(|a| !a.4);
    json!({ "apps": apps.iter().map(|a| json!({ "id": a.0, "name": a.1, "level": (a.2 * 100.0).round() / 100.0, "muted": a.3, "active": a.4 })).collect::<Vec<_>>() })
}

fn set_app(id: &str, level: Option<f32>, mute: Option<bool>) {
    for i in pactl_json(&["-f", "json", "list", "sink-inputs"]) {
        if app_name(&i).to_lowercase() != id {
            continue;
        }
        let Some(idx) = i["index"].as_u64().map(|n| n.to_string()) else { continue };
        if let Some(l) = level {
            pactl(&["set-sink-input-volume", &idx, &format!("{}%", (l.clamp(0.0, 1.0) * 100.0).round())]);
        }
        if let Some(m) = mute {
            pactl(&["set-sink-input-mute", &idx, if m { "1" } else { "0" }]);
        }
    }
}

impl Audio {
    pub fn start(events: Arc<Events>) -> Audio {
        let (tx, rx) = channel::<AudioCmd>();
        std::thread::Builder::new()
            .name("ses".into())
            .spawn(move || {
                let mut last: Option<(f32, bool)> = None;
                let (mut dev_sig, mut mix_sig) = (String::new(), String::new());
                let mut tick = 0u32;
                loop {
                    let watched = events.subscribers() > 0;
                    let cmd = rx.recv_timeout(Duration::from_millis(if watched { 700 } else { 5000 }));
                    if matches!(cmd, Err(RecvTimeoutError::Disconnected)) {
                        return;
                    }
                    if !watched && matches!(cmd, Err(RecvTimeoutError::Timeout)) {
                        last = None;
                        continue;
                    }
                    tick = tick.wrapping_add(1);
                    let mut heavy = tick % 3 == 0;
                    match cmd {
                        Ok(AudioCmd::SetLevel(l)) => {
                            set_level(l.clamp(0.0, 1.0));
                            if l > 0.0 {
                                set_mute(false);
                            }
                        }
                        Ok(AudioCmd::SetMute(m)) => set_mute(m),
                        Ok(AudioCmd::SetDefault(id)) => {
                            let ok = pactl(&["set-default-sink", &id]).is_some();
                            log!("Ses çıkışı değiştirildi: {}", if ok { "ok" } else { "başarısız" });
                            last = None;
                            heavy = true;
                        }
                        Ok(AudioCmd::SetApp { id, level, mute }) => {
                            set_app(&id, level, mute);
                            mix_sig.clear();
                            heavy = true;
                        }
                        Ok(AudioCmd::Refresh) => {
                            last = None;
                            dev_sig.clear();
                            mix_sig.clear();
                            heavy = true;
                        }
                        Ok(AudioCmd::Get(reply)) => {
                            let _ = reply.send(read_master());
                        }
                        Err(_) => {}
                    }
                    if heavy && cfg!(not(target_os = "macos")) {
                        let d = devices();
                        if d.to_string() != dev_sig {
                            dev_sig = d.to_string();
                            events.publish("audio-devices", d);
                        }
                        let m = mixer();
                        if m.to_string() != mix_sig {
                            mix_sig = m.to_string();
                            events.publish("mixer", m);
                        }
                    }
                    if let Some(now) = read_master() {
                        if last.is_none_or(|(l, m)| (l - now.0).abs() > 0.004 || m != now.1) {
                            last = Some(now);
                            events.publish("volume", json!({ "level": now.0, "muted": now.1 }));
                        }
                    }
                }
            })
            .expect("ses thread'i");
        Audio { tx }
    }

    pub fn send(&self, cmd: AudioCmd) {
        let _ = self.tx.send(cmd);
    }

    pub fn get(&self) -> Option<(f32, bool)> {
        let (tx, rx) = channel();
        self.send(AudioCmd::Get(tx));
        rx.recv_timeout(Duration::from_secs(2)).ok().flatten()
    }
}

pub fn print_devices() {
    println!("{}", devices());
    println!("{}", mixer());
}
