//! Uygulama başlatıcı (Linux/macOS): ortak katalog + kurulu uygulamalar (.desktop veya /Applications). Oyun kütüphaneleri henüz yok.
use crate::util::{home, out};
use crate::catalog::{encode, Target, CATALOG};
use crate::sync::LockExt;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

fn on_path(bin: &str) -> bool {
    std::env::var_os("PATH").is_some_and(|p| std::env::split_paths(&p).any(|d| d.join(bin).is_file()))
}

fn protocol_installed(protocol: &str) -> bool {
    on_path(protocol) || (cfg!(target_os = "macos") && PathBuf::from(format!("/Applications/{}.app", protocol[..1].to_uppercase() + &protocol[1..])).exists())
}

pub fn chrome_path() -> Option<PathBuf> {
    if cfg!(target_os = "macos") {
        let p = PathBuf::from("/Applications/Google Chrome.app");
        return p.exists().then_some(p);
    }
    ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].into_iter().find(|b| on_path(b)).map(PathBuf::from)
}

/// Adres veya belgeyi varsayılan programla açar (xdg-open / open)
pub fn shell_open(target: &str) -> bool {
    let opener = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    Command::new(opener).arg(target).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().is_ok()
}

fn open_web(url: &str) -> bool {
    debug_assert!(url.starts_with("https://"));
    if let Some(chrome) = chrome_path() {
        let ok = if cfg!(target_os = "macos") {
            Command::new("open").args(["-a", "Google Chrome", url]).spawn().is_ok()
        } else {
            Command::new(chrome).arg(url).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().is_ok()
        };
        if ok {
            return true;
        }
    }
    shell_open(url)
}

pub fn game_art(_id: &str) -> Option<String> {
    None
}

#[derive(Clone)]
struct InstalledApp {
    id: String,
    name: String,
    /// Linux: .desktop kimliği (gtk-launch); macOS: uygulama adı (open -a)
    target: String,
}

fn short_id(text: &str) -> String {
    let d = Sha256::digest(text.to_lowercase().as_bytes());
    format!("app{}", d[..8].iter().map(|b| format!("{b:02x}")).collect::<String>())
}

fn scan_apps() -> Vec<InstalledApp> {
    let mut apps = Vec::new();
    if cfg!(target_os = "macos") {
        for dir in [PathBuf::from("/Applications"), home().join("Applications")] {
            for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
                let n = e.file_name().to_string_lossy().into_owned();
                if let Some(name) = n.strip_suffix(".app") {
                    apps.push(InstalledApp { id: short_id(name), name: name.into(), target: name.into() });
                }
            }
        }
    } else {
        for dir in [PathBuf::from("/usr/share/applications"), home().join(".local/share/applications")] {
            for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
                let p = e.path();
                let Some(stem) = p.file_stem().map(|s| s.to_string_lossy().into_owned()) else { continue };
                if p.extension().is_none_or(|x| x != "desktop") {
                    continue;
                }
                let Ok(text) = std::fs::read_to_string(&p) else { continue };
                let get = |k: &str| text.lines().find_map(|l| l.strip_prefix(k).and_then(|v| v.strip_prefix('='))).map(str::trim);
                // gtk-launch'a verilecek kimlik güvenli karakterlerden oluşmalı
                let safe = stem.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c));
                if get("Type") != Some("Application") || get("NoDisplay") == Some("true") || get("Hidden") == Some("true") || !safe {
                    continue;
                }
                if let Some(name) = get("Name").filter(|n| !n.is_empty()) {
                    apps.push(InstalledApp { id: short_id(&stem), name: name.into(), target: stem });
                }
            }
        }
    }
    apps.sort_by_key(|a| a.name.to_lowercase());
    apps.dedup_by(|a, b| a.id == b.id);
    apps
}

fn open_app(a: &InstalledApp) -> bool {
    if cfg!(target_os = "macos") {
        out("open", &["-a", &a.target]).is_some()
    } else {
        Command::new("gtk-launch").arg(&a.target).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().is_ok()
    }
}

pub struct Launcher {
    cache: Mutex<Option<(Instant, Vec<InstalledApp>)>>,
}

const CACHE_FOR: Duration = Duration::from_secs(60);

impl Launcher {
    pub fn new() -> Launcher {
        Launcher { cache: Mutex::new(None) }
    }

    fn with_apps<T>(&self, f: impl FnOnce(&[InstalledApp]) -> T) -> T {
        let mut cache = self.cache.lk();
        if cache.as_ref().is_none_or(|(t, _)| t.elapsed() > CACHE_FOR) {
            *cache = Some((Instant::now(), scan_apps()));
        }
        f(&cache.as_ref().unwrap().1)
    }

    pub fn list(&self) -> Value {
        let catalog: Vec<Value> = CATALOG
            .iter()
            .filter(|e| match &e.target {
                Target::App { protocol, fallback, .. } => fallback.is_some() || protocol_installed(protocol),
                Target::Web(_) => true,
            })
            .map(|e| {
                let search = match &e.target {
                    Target::App { protocol, .. } if protocol_installed(protocol) => e.search_app.or(e.search_web).is_some(),
                    _ => e.search_web.is_some(),
                };
                json!({ "id": e.id, "name": e.name, "color": e.color, "mark": e.mark, "search": search, "media": e.media })
            })
            .collect();
        let installed = self.with_apps(|apps| apps.iter().map(|a| json!({ "id": a.id, "name": a.name })).collect::<Vec<_>>());
        let chrome = chrome_path().is_some();
        json!({ "type": "apps", "catalog": catalog, "installed": installed, "games": [], "browser": if chrome { "Chrome'da" } else { "varsayılan tarayıcıda" }, "chrome": chrome })
    }

    /// No shell icons off Windows: the phone shows initials
    pub fn icon(&self, _id: &str) -> Option<String> {
        None
    }

    pub fn launch(&self, id: &str) -> Option<(String, bool)> {
        if let Some(e) = CATALOG.iter().find(|e| e.id == id) {
            let ok = match &e.target {
                Target::Web(url) => match crate::context::find_window(e.id) {
                    Some(w) => {
                        crate::context::bring_to_front(w);
                        true
                    }
                    None => open_web(url),
                },
                Target::App { protocol, uri, fallback } => {
                    if protocol_installed(protocol) {
                        shell_open(uri)
                    } else {
                        fallback.is_some_and(open_web)
                    }
                }
            };
            log!("Başlatıldı: {} ({})", e.name, if ok { "ok" } else { "başarısız" });
            return ok.then(|| (e.name.to_string(), e.media));
        }
        let app = self.with_apps(|apps| apps.iter().find(|a| a.id == id).cloned())?;
        let ok = open_app(&app);
        log!("Başlatıldı: {} ({})", app.name, if ok { "ok" } else { "başarısız" });
        ok.then_some((app.name, false))
    }

    pub fn search(&self, id: &str, query: &str) -> Option<String> {
        let q = query.trim();
        if q.is_empty() || q.chars().count() > 200 {
            return None;
        }
        let e = CATALOG.iter().find(|e| e.id == id)?;
        let app = matches!(&e.target, Target::App { protocol, .. } if protocol_installed(protocol));
        let ok = match (app, e.search_app, e.search_web) {
            (true, Some(tpl), _) => shell_open(&tpl.replace("{q}", &encode(q))),
            (_, _, Some(tpl)) => open_web(&tpl.replace("{q}", &encode(q))),
            _ => false,
        };
        log!("Arama: {} ({})", e.name, if ok { "ok" } else { "başarısız" });
        ok.then(|| e.name.to_string())
    }
}
