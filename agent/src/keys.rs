//! Platformdan bağımsız girdi türleri: komutlar, modifiye tuşlar ve telefondan gelen tuş adı → sanal tuş kodu (Windows VK).
pub mod vk {
    pub const MEDIA_NEXT: u16 = 0xB0;
    pub const MEDIA_PREV: u16 = 0xB1;
    pub const MEDIA_PLAY_PAUSE: u16 = 0xB3;
    pub const VOLUME_MUTE: u16 = 0xAD;
    pub const VOLUME_DOWN: u16 = 0xAE;
    pub const VOLUME_UP: u16 = 0xAF;
}

pub enum Cmd {
    /// Önce buton durumu uygulanır (sürükleme başlangıcı için), sonra hareket
    Move { buttons: u8, dx: f64, dy: f64 },
    Scroll { buttons: u8, v: f64, h: f64 },
    State { buttons: u8 },
    ReleaseAll,
    TapKey(u16),
    /// Unicode metin (PC'nin klavye düzeninden bağımsız); satır sonu → Enter
    Text(String),
    /// Adlandırılmış tuş + modifiye tuşlar (ör. "enter", ["ctrl"])
    Key { key: u16, mods: Mods },
    /// Karakter tabanlı kısayol (ör. Ctrl + 'c'): tuş, öndeki pencerenin klavye düzenine göre bulunur
    Combo { ch: char, mods: Mods },
    /// İki parmakla yakınlaştır/uzaklaştır: Ctrl basılıyken fare tekerleği (tarayıcı, Office, resim görüntüleyiciler)
    Zoom(i32),
}

#[derive(Clone, Copy, Default)]
pub struct Mods {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    pub win: bool,
}

impl Mods {
    pub fn from_names<'a>(names: impl IntoIterator<Item = &'a str>) -> Mods {
        let mut m = Mods::default();
        for n in names {
            match n {
                "ctrl" => m.ctrl = true,
                "alt" => m.alt = true,
                "shift" => m.shift = true,
                "win" => m.win = true,
                _ => {}
            }
        }
        m
    }
}

/// Telefondan gelen tuş adı → sanal tuş kodu
pub fn vk_from_name(name: &str) -> Option<u16> {
    Some(match name {
        "enter" => 0x0D,
        "backspace" => 0x08,
        "tab" => 0x09,
        "esc" => 0x1B,
        "space" => 0x20,
        "pageup" => 0x21,
        "pagedown" => 0x22,
        "end" => 0x23,
        "home" => 0x24,
        "left" => 0x25,
        "up" => 0x26,
        "right" => 0x27,
        "down" => 0x28,
        "printscreen" => 0x2C,
        "insert" => 0x2D,
        "delete" => 0x2E,
        "win" => 0x5B,
        "menu" => 0x5D,
        // Fiziksel tuş konumuna bağlı kısayollar (YouTube Shift+, / Shift+. ) her klavye düzeninde aynı tuşa basılsın diye
        "comma" => 0xBC,
        "period" => 0xBE,
        "volup" => vk::VOLUME_UP,
        "voldown" => vk::VOLUME_DOWN,
        "mute" => vk::VOLUME_MUTE,
        "playpause" => vk::MEDIA_PLAY_PAUSE,
        "next" => vk::MEDIA_NEXT,
        "prev" => vk::MEDIA_PREV,
        f if f.len() <= 3 && f.starts_with('f') => {
            let n: u16 = f[1..].parse().ok()?;
            if !(1..=12).contains(&n) {
                return None;
            }
            0x70 + n - 1
        }
        _ => return None,
    })
}
