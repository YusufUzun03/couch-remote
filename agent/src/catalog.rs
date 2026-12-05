//! Hızlı başlat kataloğu (Windows ve Linux/macOS ortak)
/// Nasıl açılır
pub enum Target {
    /// Web sitesi (Chrome varsa Chrome'da)
    Web(&'static str),
    /// Kurulu uygulamanın protokolü; yoksa web adresine düşülür
    App { protocol: &'static str, uri: &'static str, fallback: Option<&'static str> },
}

pub struct Entry {
    pub id: &'static str,
    pub name: &'static str,
    /// Kutucuk rengi ve kısa işaret (resmi logo değil)
    pub color: &'static str,
    pub mark: &'static str,
    pub target: Target,
    /// Arama adresi kalıbı ({q} = kodlanmış sorgu); uygulama protokolü için ayrı kalıp
    pub search_web: Option<&'static str>,
    pub search_app: Option<&'static str>,
    /// Açılınca telefon kumanda ekranına geçsin mi
    pub media: bool,
}

pub const CATALOG: &[Entry] = &[
    Entry { id: "netflix", name: "Netflix", color: "#E50914", mark: "N", target: Target::Web("https://www.netflix.com/browse"),
        search_web: Some("https://www.netflix.com/search?q={q}"), search_app: None, media: true },
    Entry { id: "youtube", name: "YouTube", color: "#FF0033", mark: "▶", target: Target::Web("https://www.youtube.com/"),
        search_web: Some("https://www.youtube.com/results?search_query={q}"), search_app: None, media: true },
    Entry { id: "spotify", name: "Spotify", color: "#1DB954", mark: "S",
        target: Target::App { protocol: "spotify", uri: "spotify:", fallback: Some("https://open.spotify.com/") },
        search_web: Some("https://open.spotify.com/search/{q}"), search_app: Some("spotify:search:{q}"), media: true },
    Entry { id: "primevideo", name: "Prime Video", color: "#00A8E1", mark: "P", target: Target::Web("https://www.primevideo.com/"),
        search_web: Some("https://www.primevideo.com/search/?phrase={q}"), search_app: None, media: true },
    Entry { id: "disneyplus", name: "Disney+", color: "#113CCF", mark: "D+", target: Target::Web("https://www.disneyplus.com/"),
        search_web: None, search_app: None, media: true },
    Entry { id: "twitch", name: "Twitch", color: "#9146FF", mark: "T", target: Target::Web("https://www.twitch.tv/"),
        search_web: Some("https://www.twitch.tv/search?term={q}"), search_app: None, media: true },
    Entry { id: "ytmusic", name: "YouTube Music", color: "#FF0033", mark: "♪", target: Target::Web("https://music.youtube.com/"),
        search_web: Some("https://music.youtube.com/search?q={q}"), search_app: None, media: true },
    Entry { id: "tabii", name: "tabii", color: "#5B2EE5", mark: "t", target: Target::Web("https://www.tabii.com/"),
        search_web: None, search_app: None, media: true },
    Entry { id: "exxen", name: "Exxen", color: "#F2A900", mark: "E", target: Target::Web("https://www.exxen.com/"),
        search_web: None, search_app: None, media: true },
    Entry { id: "steambp", name: "Steam Big Picture", color: "#1B2838", mark: "◉",
        target: Target::App { protocol: "steam", uri: "steam://open/bigpicture", fallback: None },
        search_web: None, search_app: None, media: false },
];

// ------------------------------------------------------------------ yardımcılar

/// URL için yüzde kodlama (UTF-8, RFC 3986 ayrılmamış karakterler hariç)
pub fn encode(q: &str) -> String {
    q.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}
