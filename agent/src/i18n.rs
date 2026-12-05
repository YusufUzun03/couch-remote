//! PC programının kendi pencere, menü ve bildirim metinleri: Windows'un görüntü diline göre Türkçe veya İngilizce.
//! (Telefondaki arayüz ve yönetim sayfası kendi dil seçimini yapar; bu sadece programın yerel pencereleri içindir.)
//! COUCH_LANG=tr|en ortam değişkeni seçimi zorlar (deneme için). Günlük satırları her zaman Türkçe kalır.
use std::sync::OnceLock;
#[cfg(windows)]
use windows::Win32::Globalization::GetUserDefaultUILanguage;

#[cfg(windows)]
const LANG_TURKISH: u16 = 0x1F;

pub fn is_tr() -> bool {
    static TR: OnceLock<bool> = OnceLock::new();
    *TR.get_or_init(|| match std::env::var("COUCH_LANG").as_deref() {
        Ok("tr") => true,
        Ok("en") => false,
        #[cfg(windows)]
        _ => (unsafe { GetUserDefaultUILanguage() } & 0x3FF) == LANG_TURKISH,
        #[cfg(not(windows))]
        _ => std::env::var("LANG").is_ok_and(|l| l.starts_with("tr")),
    })
}

/// İki dilden uygun olanı seçer
pub fn pick<'a>(tr: &'a str, en: &'a str) -> &'a str {
    if is_tr() { tr } else { en }
}
