//! Linux: MPRIS (`playerctl`). macOS: yalnız medya tuşları (now-playing bilgisi yok).
//! playerctl yoksa komutlar medya tuşlarıyla karşılanır.
use crate::events::Events;
use crate::input::{vk, Cmd, Input};
use serde_json::json;
use std::process::Command;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::Duration;

pub enum MediaCmd {
    PlayPause,
    Next,
    Prev,
    Seek(f64),
    SeekBy(f64),
}

#[derive(Clone)]
pub struct Media {
    tx: Sender<MediaCmd>,
}

fn playerctl(args: &[&str]) -> Option<String> {
    let o = Command::new("playerctl").args(args).output().ok()?;
    o.status.success().then(|| String::from_utf8_lossy(&o.stdout).trim().to_string())
}

fn command(cmd: &MediaCmd) -> bool {
    match cmd {
        MediaCmd::PlayPause => playerctl(&["play-pause"]),
        MediaCmd::Next => playerctl(&["next"]),
        MediaCmd::Prev => playerctl(&["previous"]),
        MediaCmd::Seek(s) => playerctl(&["position", &s.to_string()]),
        MediaCmd::SeekBy(d) => playerctl(&["position", &format!("{}{}", d.abs(), if *d < 0.0 { "-" } else { "+" })]),
    }
    .is_some()
}

fn fallback(input: &Input, cmd: MediaCmd) {
    match cmd {
        MediaCmd::PlayPause => input.send(Cmd::TapKey(vk::MEDIA_PLAY_PAUSE)),
        MediaCmd::Next => input.send(Cmd::TapKey(vk::MEDIA_NEXT)),
        MediaCmd::Prev => input.send(Cmd::TapKey(vk::MEDIA_PREV)),
        MediaCmd::SeekBy(d) => input.send(Cmd::TapKey(if d < 0.0 { 0x25 } else { 0x27 })),
        MediaCmd::Seek(_) => {}
    }
}

fn info() -> serde_json::Value {
    let fmt = "{{status}}\t{{title}}\t{{artist}}\t{{playerName}}\t{{mpris:length}}";
    let Some(line) = playerctl(&["metadata", "--format", fmt]).filter(|l| !l.is_empty()) else { return json!({ "active": false }) };
    let f: Vec<&str> = line.split('\t').collect();
    let pos: f64 = playerctl(&["position"]).and_then(|p| p.parse().ok()).unwrap_or(0.0);
    let dur = f.get(4).and_then(|d| d.parse::<f64>().ok()).unwrap_or(0.0) / 1e6; // µs → s
    json!({
        "active": true, "title": f.get(1).unwrap_or(&""), "artist": f.get(2).unwrap_or(&""),
        "app": crate::audio::pretty_name(f.get(3).unwrap_or(&"")), "playing": f.first() == Some(&"Playing"),
        "position": pos, "duration": dur, "thumb": null,
    })
}

impl Media {
    pub fn start(input: Input, events: Arc<Events>) -> Media {
        let (tx, rx) = channel::<MediaCmd>();
        std::thread::Builder::new()
            .name("medya".into())
            .spawn(move || loop {
                match rx.recv_timeout(Duration::from_secs(1)) {
                    Ok(cmd) => {
                        if !command(&cmd) {
                            fallback(&input, cmd);
                        }
                        std::thread::sleep(Duration::from_millis(150));
                    }
                    Err(RecvTimeoutError::Timeout) => {}
                    Err(RecvTimeoutError::Disconnected) => return,
                }
                if cfg!(target_os = "linux") && events.subscribers() > 0 {
                    events.publish("media", info());
                }
            })
            .expect("medya thread'i");
        Media { tx }
    }

    pub fn send(&self, cmd: MediaCmd) {
        let _ = self.tx.send(cmd);
    }

    /// MPRIS has no per-session addressing here: the target is ignored
    pub fn send_to(&self, cmd: MediaCmd, _session: Option<String>) {
        self.send(cmd);
    }
}
