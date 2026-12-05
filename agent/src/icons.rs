//! Uygulama simgesi (kanepe + kumanda + sinyal). `tools/make-web-icons.mjs` web/logo.svg'den üretir, dosyalar derlemeye gömülür.
//! Aynı tasarımın SVG hali web sayfalarında (yönetim, indirme sayfası) kullanılır.

/// Tam kare PNG (iOS ana ekran simgesinin köşelerini kendisi yuvarlar). 180/192/512 dışında 512 döner.
pub fn png(size: u32) -> Vec<u8> {
    match size {
        180 => include_bytes!("../assets/icons/icon-180.png").to_vec(),
        192 => include_bytes!("../assets/icons/icon-192.png").to_vec(),
        _ => include_bytes!("../assets/icons/icon-512.png").to_vec(),
    }
}

/// Tepsi simgesi: 32x32 ham RGBA, köşeler şeffaf
pub fn tray_rgba() -> Vec<u8> {
    include_bytes!("../assets/icons/tray-32.rgba").to_vec()
}
