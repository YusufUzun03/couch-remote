//! Linux/macOS girdi: enigo (X11/CGEvent). Windows sürümüyle aynı genel arayüz.
use crate::sync::LockExt;
use enigo::{Axis, Button, Coordinate, Direction, Enigo, Key, Keyboard, Mouse, Settings};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Instant;

pub use crate::keys::*;

pub fn cursor_pos() -> (i32, i32) {
    Enigo::new(&Settings::default()).ok().and_then(|e| e.location().ok()).unwrap_or((0, 0))
}

/// Windows VK kodu → enigo tuşu
fn key_of(vk: u16) -> Option<Key> {
    Some(match vk {
        0x0D => Key::Return,
        0x08 => Key::Backspace,
        0x09 => Key::Tab,
        0x1B => Key::Escape,
        0x20 => Key::Space,
        0x21 => Key::PageUp,
        0x22 => Key::PageDown,
        0x23 => Key::End,
        0x24 => Key::Home,
        0x25 => Key::LeftArrow,
        0x26 => Key::UpArrow,
        0x27 => Key::RightArrow,
        0x28 => Key::DownArrow,
        0x2E => Key::Delete,
        0x5B => Key::Meta,
        0xBC => Key::Unicode(','),
        0xBE => Key::Unicode('.'),
        vk::VOLUME_UP => Key::VolumeUp,
        vk::VOLUME_DOWN => Key::VolumeDown,
        vk::VOLUME_MUTE => Key::VolumeMute,
        vk::MEDIA_PLAY_PAUSE => Key::MediaPlayPause,
        vk::MEDIA_NEXT => Key::MediaNextTrack,
        vk::MEDIA_PREV => Key::MediaPrevTrack,
        0x30..=0x39 | 0x41..=0x5A => Key::Unicode((vk as u8 as char).to_ascii_lowercase()),
        0x70 => Key::F1,
        0x71 => Key::F2,
        0x72 => Key::F3,
        0x73 => Key::F4,
        0x74 => Key::F5,
        0x75 => Key::F6,
        0x76 => Key::F7,
        0x77 => Key::F8,
        0x78 => Key::F9,
        0x79 => Key::F10,
        0x7A => Key::F11,
        0x7B => Key::F12,
        _ => return None, // shortcut: PrintScreen/Insert/Menu platformlar arası eşleşmiyor, gerekirse eklenir
    })
}

fn mod_keys(m: Mods) -> Vec<Key> {
    let mut v = Vec::new();
    if m.ctrl {
        v.push(Key::Control);
    }
    if m.alt {
        v.push(Key::Alt);
    }
    if m.shift {
        v.push(Key::Shift);
    }
    if m.win {
        v.push(Key::Meta);
    }
    v
}

fn chord(e: &mut Enigo, key: Key, mods: Mods) {
    let ms = mod_keys(mods);
    for k in &ms {
        let _ = e.key(*k, Direction::Press);
    }
    let _ = e.key(key, Direction::Click);
    for k in ms.iter().rev() {
        let _ = e.key(*k, Direction::Release);
    }
}

#[derive(Clone)]
pub struct Input {
    tx: Sender<Cmd>,
}

impl Input {
    pub fn start(stats: Arc<Mutex<crate::stats::Stats>>) -> Input {
        let (tx, rx) = channel::<Cmd>();
        std::thread::Builder::new()
            .name("girdi".into())
            .spawn(move || {
                let mut e = match Enigo::new(&Settings::default()) {
                    Ok(e) => e,
                    Err(err) => {
                        log!("Girdi başlatılamadı (X11 oturumu gerekir, Wayland desteklenmez): {err}");
                        return;
                    }
                };
                let (mut buttons, mut wheel, mut hwheel) = (0u8, 0.0f64, 0.0f64);
                let (mut fx, mut fy) = (0.0f64, 0.0f64);
                let set_buttons = |e: &mut Enigo, cur: &mut u8, mask: u8| {
                    for (bit, b) in [Button::Left, Button::Right, Button::Middle].into_iter().enumerate() {
                        if (mask ^ *cur) & (1 << bit) != 0 {
                            let _ = e.button(b, if mask & (1 << bit) != 0 { Direction::Press } else { Direction::Release });
                        }
                    }
                    *cur = mask;
                };
                while let Ok(cmd) = rx.recv() {
                    let t0 = Instant::now();
                    let measured = matches!(cmd, Cmd::Move { .. } | Cmd::Scroll { .. });
                    match cmd {
                        Cmd::Move { buttons: b, dx, dy } => {
                            set_buttons(&mut e, &mut buttons, b);
                            // küsurat biriktirilir: yavaş hareketler kaybolmasın
                            fx += dx;
                            fy += dy;
                            let (ix, iy) = (fx.trunc(), fy.trunc());
                            fx -= ix;
                            fy -= iy;
                            if ix != 0.0 || iy != 0.0 {
                                let _ = e.move_mouse(ix as i32, iy as i32, Coordinate::Rel);
                            }
                        }
                        Cmd::Scroll { buttons: b, v, h } => {
                            set_buttons(&mut e, &mut buttons, b);
                            // Windows: 120 = bir çentik. enigo: pozitif = aşağı, Windows'ta pozitif = yukarı.
                            wheel += v / 120.0;
                            hwheel += h / 120.0;
                            let (w, hw) = (wheel.trunc(), hwheel.trunc());
                            wheel -= w;
                            hwheel -= hw;
                            if w != 0.0 {
                                let _ = e.scroll(-(w as i32), Axis::Vertical);
                            }
                            if hw != 0.0 {
                                let _ = e.scroll(hw as i32, Axis::Horizontal);
                            }
                        }
                        Cmd::State { buttons: b } => {
                            set_buttons(&mut e, &mut buttons, b);
                            wheel = 0.0;
                            hwheel = 0.0;
                        }
                        Cmd::ReleaseAll => set_buttons(&mut e, &mut buttons, 0),
                        Cmd::TapKey(k) => {
                            if let Some(k) = key_of(k) {
                                let _ = e.key(k, Direction::Click);
                            }
                        }
                        Cmd::Text(t) => {
                            let _ = e.text(&t);
                        }
                        Cmd::Key { key, mods } => {
                            if let Some(k) = key_of(key) {
                                chord(&mut e, k, mods);
                            }
                        }
                        Cmd::Combo { ch, mut mods } => {
                            mods.shift |= ch.is_ascii_uppercase();
                            chord(&mut e, Key::Unicode(ch.to_ascii_lowercase()), mods);
                        }
                        Cmd::Zoom(steps) => {
                            let steps = steps.clamp(-5, 5);
                            let _ = e.key(Key::Control, Direction::Press);
                            let _ = e.scroll(-steps, Axis::Vertical);
                            let _ = e.key(Key::Control, Direction::Release);
                        }
                    }
                    if measured {
                        stats.lk().add_proc(t0.elapsed().as_secs_f64() * 1000.0);
                    }
                }
            })
            .expect("girdi thread'i");
        Input { tx }
    }

    pub fn send(&self, cmd: Cmd) {
        let _ = self.tx.send(cmd);
    }

    pub fn release_all(&self) {
        self.send(Cmd::ReleaseAll);
    }
}

pub fn selftest() -> Vec<((i32, i32), (i32, i32))> {
    Vec::new() // shortcut: imleç koordinat öz testi yalnız Windows'ta
}
