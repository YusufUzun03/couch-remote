//! Oyun maç kabulü anahtarı: varsayılan kapalı. Açıksa veri klasöründe `game-accept.on` dosyası durur (yeniden başlatmada kalır).
use std::path::PathBuf;
use std::sync::atomic::{AtomicU8, Ordering::Relaxed};

const UNREAD: u8 = 2;
static STATE: AtomicU8 = AtomicU8::new(UNREAD);

fn file() -> PathBuf {
    crate::state::data_dir().join("game-accept.on")
}

pub fn enabled() -> bool {
    match STATE.load(Relaxed) {
        UNREAD => {
            let on = file().exists();
            STATE.store(on as u8, Relaxed);
            on
        }
        v => v == 1,
    }
}

pub fn set(on: bool) {
    STATE.store(on as u8, Relaxed);
    if on {
        let _ = std::fs::create_dir_all(crate::state::data_dir());
        let _ = std::fs::write(file(), b"1");
    } else {
        let _ = std::fs::remove_file(file());
    }
}
