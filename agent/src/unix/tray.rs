//! Tepsi simgesi bu platformlarda henüz yok (Linux'ta gtk, macOS'ta ana thread gerekir).
//! shortcut: simgesiz çalışır; yönetim sayfasına tarayıcıdan ulaşılır. Eklenirken tray-icon + gtk ya da ayrı yardımcı gerekir.
use crate::app::App;
use std::sync::Arc;

pub fn start(_app: Arc<App>) {}
