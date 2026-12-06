//! Yeni sürüm denetimi: GitHub'daki son release'e bakar (curl, Windows 10/11'de hazır gelir).
//! Kendini indirmez; kullanıcı siteden indirip çalıştırır, mevcut güncelleme akışı üstüne kurar.
use std::time::Duration;

pub const RELEASES_URL: &str = "https://github.com/YusufUzun03/couch-remote/releases/latest";
const API_URL: &str = "https://api.github.com/repos/YusufUzun03/couch-remote/releases/latest";
const CURRENT: &str = env!("CARGO_PKG_VERSION");

fn parse(v: &str) -> Option<[u32; 3]> {
    let mut parts = v.trim().trim_start_matches('v').split('.').map(|p| p.parse::<u32>().ok());
    Some([parts.next()??, parts.next()??, parts.next()??])
}

/// `latest`, `current`'tan yüksek mi (okunamayan sürüm yeni sayılmaz)
pub fn is_newer(latest: &str, current: &str) -> bool {
    matches!((parse(latest), parse(current)), (Some(l), Some(c)) if l > c)
}

/// GitHub'daki son sürüm ("0.13.1"); ağ yoksa veya yanıt bozuksa None
pub fn latest_version() -> Option<String> {
    let mut cmd = std::process::Command::new(if cfg!(windows) { "curl.exe" } else { "curl" });
    cmd.args(["-sSL", "--max-time", "15", "-H", "Accept: application/vnd.github+json", API_URL]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let out = cmd.output().ok().filter(|o| o.status.success())?;
    let json: serde_json::Value = serde_json::from_slice(&out.stdout).ok()?;
    Some(json["tag_name"].as_str()?.trim_start_matches('v').to_string())
}

/// Yeni sürüm varsa numarası
pub fn check() -> Option<String> {
    latest_version().filter(|v| is_newer(v, CURRENT))
}

/// Açılışta (60 sn sonra) ve günde bir arka planda bakar; yeni sürümde bir bildirim gösterir.
/// COUCH_DEV veya COUCH_NO_UPDATE_CHECK ayarlıysa hiç ağa çıkmaz.
pub fn start() {
    if std::env::var_os("COUCH_DEV").is_some() || std::env::var_os("COUCH_NO_UPDATE_CHECK").is_some() {
        return;
    }
    std::thread::Builder::new()
        .name("surum".into())
        .spawn(|| {
            let mut told = String::new();
            std::thread::sleep(Duration::from_secs(60));
            loop {
                if let Some(v) = check().filter(|v| *v != told) {
                    crate::log!("Yeni sürüm var: {v}");
                    crate::notify::toast(
                        crate::i18n::pick("CouchRemote'un yeni sürümü var", "A new CouchRemote version is available"),
                        &format!("{v} · {}", crate::i18n::pick("Tepsi menüsü › Güncellemeyi denetle", "Tray menu › Check for updates")),
                        None,
                    );
                    told = v;
                }
                std::thread::sleep(Duration::from_secs(24 * 3600));
            }
        })
        .ok();
}

/// Tepsi menüsünden elle denetim: sonucu pencereyle bildirir, yeni sürümde indirme sayfasını açar
pub fn check_now() {
    let tr = crate::i18n::is_tr();
    match latest_version() {
        None => {
            crate::system::message(
                if tr { "Sürüm denetlenemedi. İnternet bağlantını kontrol edip tekrar dene." } else { "Couldn't check for updates. Check your internet connection and try again." },
                false,
            );
        }
        Some(v) if is_newer(&v, CURRENT) => {
            let text = if tr {
                format!("Yeni sürüm var: {v} (sende {CURRENT}).\n\nİndirme sayfası açılsın mı? İndirdiğin dosyayı çalıştırınca eskisinin üstüne kurulur.")
            } else {
                format!("A new version is available: {v} (you have {CURRENT}).\n\nOpen the download page? Running the downloaded file updates this install.")
            };
            if crate::system::message(&text, true) {
                crate::system::open_url(RELEASES_URL);
            }
        }
        Some(_) => {
            crate::system::message(if tr { "CouchRemote güncel." } else { "CouchRemote is up to date." }, false);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_versions_numerically() {
        assert!(is_newer("0.13.2", "0.13.1"));
        assert!(is_newer("v0.14.0", "0.13.9"));
        assert!(is_newer("0.13.10", "0.13.9"));
        assert!(!is_newer("0.13.1", "0.13.1"));
        assert!(!is_newer("0.12.9", "0.13.1"));
        assert!(!is_newer("garbage", "0.13.1"));
    }
}
