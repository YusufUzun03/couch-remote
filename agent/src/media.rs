//! "Şu an çalıyor": Windows medya oturumu (SMTC) — Spotify, tarayıcılar (YouTube, Netflix), VLC, Medya Oynatıcı…
//! Ayrı bir thread her saniye durumu okur ve bağlı telefonlara yayınlar. Komutlar (oynat/duraklat, ileri, sarma)
//! doğrudan oturuma gider: pencere öne gelmeden çalışır. Oturum yoksa medya tuşlarına geri düşülür.
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::Arc;
use std::time::Duration;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession as Session,
    GlobalSystemMediaTransportControlsSessionManager as Manager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
};
use windows::Storage::Streams::DataReader;

use crate::events::Events;
use crate::input::{vk, Cmd, Input};

const TICKS_PER_SEC: f64 = 10_000_000.0;
const MAX_THUMB_BYTES: u32 = 1024 * 1024;
/// DateTime (1601'den beri 100 ns) ile Unix zamanı arasındaki fark
const EPOCH_DIFF_TICKS: i64 = 116_444_736_000_000_000;

pub enum MediaCmd {
    PlayPause,
    Next,
    Prev,
    /// Mutlak konum (saniye)
    Seek(f64),
    /// Göreli sarma (saniye)
    SeekBy(f64),
}

#[derive(Clone)]
pub struct Media {
    /// (command, target session id; None = Windows' current session)
    tx: Sender<(MediaCmd, Option<String>)>,
}

impl Media {
    /// Son durum (kapak dahil) olaylarda saklanır; telefona kapak sadece parça değişince gönderilir
    pub fn start(input: Input, events: Arc<Events>) -> Media {
        let (tx, rx) = channel::<(MediaCmd, Option<String>)>();
        std::thread::Builder::new()
            .name("medya".into())
            .spawn(move || {
                let manager = match Manager::RequestAsync().and_then(|op| op.join()) {
                    Ok(m) => m,
                    Err(e) => {
                        crate::log!("Medya oturumu yöneticisi açılamadı: {e}");
                        // Yine de komutları medya tuşlarıyla karşıla
                        while let Ok((cmd, _)) = rx.recv() {
                            fallback(&input, cmd);
                        }
                        return;
                    }
                };
                let mut last_key = String::new();
                let mut thumb: Option<String> = None;
                let mut thumb_tries = 0u8;
                // Other open sessions: id -> (track key, cover, retries left); the cover is read once per track
                let mut others_cache: HashMap<String, (String, Option<String>, u8)> = HashMap::new();
                loop {
                    match rx.recv_timeout(Duration::from_secs(1)) {
                        Ok((cmd, target)) => {
                            match target {
                                // A stale id (session closed) does nothing: never hit another player by mistake
                                Some(id) => {
                                    if let Some(s) = find_session(&manager, &id) {
                                        let _ = command(&s, &cmd);
                                    }
                                }
                                None => {
                                    let session = manager.GetCurrentSession().ok();
                                    if !session.as_ref().is_some_and(|s| command(s, &cmd).unwrap_or(false)) {
                                        fallback(&input, cmd);
                                    }
                                }
                            }
                            std::thread::sleep(Duration::from_millis(150)); // oturum durumu güncellensin
                        }
                        Err(RecvTimeoutError::Timeout) => {}
                        Err(RecvTimeoutError::Disconnected) => return,
                    }
                    let current = manager.GetCurrentSession().ok();
                    let (mut info, key) = match current.as_ref().and_then(|s| read(s).ok()) {
                        Some(x) => x,
                        None => (json!({ "active": false }), String::new()),
                    };
                    let session = !key.is_empty();
                    let mut send = info.clone();
                    if session && key != last_key {
                        // Parça değişti: kapak görselini bir kez oku ve gönder
                        thumb = current.as_ref().and_then(read_thumb);
                        send["thumb"] = json!(thumb);
                        last_key = key;
                        thumb_tries = 0;
                    } else if !session {
                        thumb = None;
                        last_key.clear();
                    } else if thumb.is_none() && thumb_tries < 10 {
                        // Spotify, browsers etc. publish the cover a moment after the title: retry a few seconds
                        thumb_tries += 1;
                        thumb = current.as_ref().and_then(read_thumb);
                        if thumb.is_some() {
                            send["thumb"] = json!(thumb);
                        }
                    }
                    info["thumb"] = json!(thumb);
                    let cur_id = info["id"].as_str().unwrap_or("").to_string();
                    let (keep_others, send_others) = others(&manager, &cur_id, &mut others_cache);
                    info["others"] = json!(keep_others);
                    send["others"] = json!(send_others);
                    events.publish_split("media", info, send);
                }
            })
            .expect("medya thread'i");
        Media { tx }
    }

    pub fn send(&self, cmd: MediaCmd) {
        let _ = self.tx.send((cmd, None));
    }

    /// Command for one specific session (SourceAppUserModelId), e.g. the second player on the phone
    pub fn send_to(&self, cmd: MediaCmd, session: Option<String>) {
        let _ = self.tx.send((cmd, session));
    }
}

fn find_session(manager: &Manager, id: &str) -> Option<Session> {
    manager.GetSessions().ok()?.into_iter().find(|s| s.SourceAppUserModelId().is_ok_and(|a| a == id))
}

/// Open sessions other than the current one, for the phone's compact rows. Returns (stored, broadcast):
/// the stored copy always carries the cover, the broadcast one only when the track changed.
fn others(manager: &Manager, cur_id: &str, cache: &mut HashMap<String, (String, Option<String>, u8)>) -> (Vec<Value>, Vec<Value>) {
    let (mut keep, mut send) = (Vec::new(), Vec::new());
    let mut seen = Vec::new();
    for s in manager.GetSessions().ok().into_iter().flatten() {
        let Ok((mut info, key)) = read(&s) else { continue };
        let id = info["id"].as_str().unwrap_or("").to_string();
        let blank = info["title"] == "" && info["artist"] == "";
        if id == cur_id || blank || seen.contains(&id) {
            continue;
        }
        seen.push(id.clone());
        let mut changed = cache.get(&id).is_none_or(|(k, _, _)| *k != key);
        if changed {
            cache.insert(id.clone(), (key, read_thumb(&s), 10));
        } else if let Some(e) = cache.get_mut(&id).filter(|e| e.1.is_none() && e.2 > 0) {
            // Cover published late: retry a few times, then send it once
            e.2 -= 1;
            e.1 = read_thumb(&s);
            changed = e.1.is_some();
        }
        info["thumb"] = json!(cache[&id].1);
        keep.push(info.clone());
        if !changed {
            info.as_object_mut().map(|o| o.remove("thumb"));
        }
        send.push(info);
    }
    cache.retain(|id, _| seen.contains(id));
    (keep, send)
}

fn fallback(input: &Input, cmd: MediaCmd) {
    match cmd {
        MediaCmd::PlayPause => input.send(Cmd::TapKey(vk::MEDIA_PLAY_PAUSE)),
        MediaCmd::Next => input.send(Cmd::TapKey(vk::MEDIA_NEXT)),
        MediaCmd::Prev => input.send(Cmd::TapKey(vk::MEDIA_PREV)),
        // Çoğu oynatıcıda ← / → sarar
        MediaCmd::SeekBy(d) => input.send(Cmd::TapKey(if d < 0.0 { 0x25 } else { 0x27 })),
        MediaCmd::Seek(_) => {}
    }
}

fn command(s: &Session, cmd: &MediaCmd) -> windows::core::Result<bool> {
    Ok(match cmd {
        MediaCmd::PlayPause => s.TryTogglePlayPauseAsync()?.join()?,
        MediaCmd::Next => s.TrySkipNextAsync()?.join()?,
        MediaCmd::Prev => s.TrySkipPreviousAsync()?.join()?,
        MediaCmd::Seek(sec) => s.TryChangePlaybackPositionAsync((sec.max(0.0) * TICKS_PER_SEC) as i64)?.join()?,
        MediaCmd::SeekBy(d) => {
            let (pos, end) = position(s)?;
            let target = (pos + d).clamp(0.0, if end > 0.0 { end } else { f64::MAX });
            s.TryChangePlaybackPositionAsync((target * TICKS_PER_SEC) as i64)?.join()?
        }
    })
}

fn now_ticks() -> i64 {
    let unix = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default();
    EPOCH_DIFF_TICKS + (unix.as_nanos() / 100) as i64
}

/// Şu anki konum ve toplam süre (saniye). Oturum konumu son güncelleme anına aittir; çalıyorsa geçen süre eklenir.
fn position(s: &Session) -> windows::core::Result<(f64, f64)> {
    let t = s.GetTimelineProperties()?;
    let mut pos = t.Position()?.Duration as f64 / TICKS_PER_SEC;
    let end = t.EndTime()?.Duration as f64 / TICKS_PER_SEC;
    let playing = s.GetPlaybackInfo()?.PlaybackStatus()? == Status::Playing;
    if playing {
        let elapsed = (now_ticks() - t.LastUpdatedTime()?.UniversalTime) as f64 / TICKS_PER_SEC;
        if (0.0..86_400.0).contains(&elapsed) {
            pos += elapsed;
        }
    }
    Ok((if end > 0.0 { pos.min(end) } else { pos }, end))
}

/// Oturum bilgisi + parçayı tanımlayan anahtar (kapak görselini sadece değişince okumak için)
fn read(s: &Session) -> windows::core::Result<(Value, String)> {
    let props = s.TryGetMediaPropertiesAsync()?.join()?;
    let title = props.Title()?.to_string();
    let artist = props.Artist()?.to_string();
    let app = s.SourceAppUserModelId()?.to_string();
    let status = s.GetPlaybackInfo()?.PlaybackStatus()?;
    let (pos, end) = position(s).unwrap_or((0.0, 0.0));
    let key = format!("{app}\u{1}{title}\u{1}{artist}");
    Ok((
        json!({
            "active": true, "id": app, "title": title, "artist": artist, "app": app_name(&app),
            "playing": status == Status::Playing, "position": pos, "duration": end,
        }),
        key,
    ))
}

/// "Spotify.exe", "Chrome", "308046B0AF4A39CB" gibi kimliklerden okunabilir ad
fn app_name(id: &str) -> String {
    let lower = id.to_lowercase();
    for (needle, name) in [
        ("spotify", "Spotify"), ("chrome", "Chrome"), ("msedge", "Edge"), ("firefox", "Firefox"), ("opera", "Opera"),
        ("brave", "Brave"), ("vlc", "VLC"), ("netflix", "Netflix"), ("zunemusic", "Medya Oynatıcı"), ("zunevideo", "Filmler ve TV"),
        ("308046b0af4a39cb", "Firefox"),
    ] {
        if lower.contains(needle) {
            return name.into();
        }
    }
    id.split(['!', '\\']).next_back().unwrap_or(id).trim_end_matches(".exe").into()
}

fn read_thumb(s: &Session) -> Option<String> {
    let props = s.TryGetMediaPropertiesAsync().ok()?.join().ok()?;
    let stream = props.Thumbnail().ok()?.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()?;
    // A truncated image is a broken image: skip oversized covers instead of cutting them
    if size == 0 || size > MAX_THUMB_BYTES as u64 {
        return None;
    }
    let size = size as u32;
    let ctype = stream.ContentType().map(|c| c.to_string()).unwrap_or_default();
    let reader = DataReader::CreateDataReader(&stream).ok()?;
    let loaded = reader.LoadAsync(size).ok()?.join().ok()?;
    let mut buf = vec![0u8; loaded as usize];
    reader.ReadBytes(&mut buf).ok()?;
    let mime = if ctype.starts_with("image/") { ctype } else { "image/png".into() };
    Some(format!("data:{mime};base64,{}", B64.encode(buf)))
}
