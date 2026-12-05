//! macOS'ta tepsi simgesi yok: tray-icon ana thread'de NSApplication döngüsü ister.
//! shortcut: simgesiz çalışır; yönetim sayfasına tarayıcıdan ulaşılır. Eklenirken main.rs'in ana thread'i döngüye vermesi gerekir.
use crate::app::App;
use std::sync::Arc;

pub fn start(_app: Arc<App>) {}
