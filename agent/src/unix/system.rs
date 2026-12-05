//! Linux/macOS entegrasyonu: tek örnek, oturumla başlama, yönetim penceresi. Kendini kurma, güvenlik duvarı ve ağ profili yok.
use crate::util::{home, out};
use anyhow::{anyhow, Result};
use std::fs::File;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub fn install_dir() -> PathBuf {
    current_exe().parent().map(Path::to_path_buf).unwrap_or_default()
}

pub fn installed_exe() -> PathBuf {
    current_exe()
}

fn current_exe() -> PathBuf {
    std::env::current_exe().unwrap_or_default()
}

pub fn is_installed_copy() -> bool {
    false
}

/// Kendini kopyalayıp kurma yok: ikili olduğu yerden çalışır
pub fn should_self_install() -> bool {
    false
}

/// Kullanıcıya iletişim kutusu (zenity / osascript); araç yoksa günlüğe yazılır. Soru ise "Evet" mi döner.
pub fn message(text: &str, question: bool) -> bool {
    if cfg!(target_os = "macos") {
        let esc = text.replace('\\', "\\\\").replace('"', "\\\"");
        let buttons = if question { "buttons {\"Hayır\", \"Evet\"} default button \"Evet\"" } else { "buttons {\"OK\"}" };
        let script = format!("display dialog \"{esc}\" with title \"CouchRemote\" {buttons}");
        return out("osascript", &["-e", &script]).is_some_and(|r| !question || r.contains("Evet"));
    }
    let kind = if question { "--question" } else { "--info" };
    match Command::new("zenity").args([kind, "--title=CouchRemote", "--no-markup", &format!("--text={text}")]).stdin(Stdio::null()).status() {
        Ok(s) => s.success(),
        Err(_) => {
            log!("{text}");
            false
        }
    }
}

pub fn open_url(url: &str) {
    crate::launcher::shell_open(url);
}

/// Yönetim sayfasını Chrome `--app` penceresiyle, yoksa varsayılan tarayıcıyla açar
pub fn open_admin(url: &str) {
    let ok = crate::launcher::chrome_path()
        .filter(|_| !cfg!(target_os = "macos"))
        .is_some_and(|c| Command::new(c).arg(format!("--app={url}")).arg("--window-size=1180,800").spawn().is_ok());
    if !ok {
        open_url(url);
    }
}

// ------------------------------------------------------------------ tek örnek

pub struct InstanceGuard(#[allow(dead_code)] File);

/// İlk örnekse kilidi döner; program zaten çalışıyorsa None. Kilit, süreç ölünce işletim sistemi tarafından bırakılır.
pub fn single_instance() -> Option<InstanceGuard> {
    let dir = crate::state::data_dir();
    std::fs::create_dir_all(&dir).ok()?;
    // Test örneği (COUCH_PORT_BASE) gerçek programla çakışmasın diye ayrı kilit dosyası kullanır
    let name = if std::env::var_os("COUCH_PORT_BASE").is_some() { format!("agent-{}.lock", crate::http_port()) } else { "agent.lock".to_string() };
    let f = File::options().create(true).truncate(false).write(true).open(dir.join(name)).ok()?;
    f.try_lock().ok()?;
    Some(InstanceGuard(f))
}

/// Programı (yedek geri yükleme sonrası) kapatıp 2 sn sonra yeniden açar
pub fn restart_soon() {
    let exe = std::env::current_exe().unwrap_or_default();
    let _ = Command::new("sh").arg("-c").arg("sleep 2; exec \"$0\" --background").arg(exe).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_millis(600));
        std::process::exit(0);
    });
}

// ------------------------------------------------------------------ çalışan örnekle konuşma

/// Çalışan örneğin yönetim API'sine istek; gövdeyi döner
fn admin_request(method: &str, path: &str) -> Option<String> {
    use std::io::{Read, Write};
    let key = std::fs::read_to_string(crate::state::data_dir().join("admin.token")).ok()?;
    let addr: std::net::SocketAddr = ([127, 0, 0, 1], crate::admin_port()).into();
    let mut s = std::net::TcpStream::connect_timeout(&addr, std::time::Duration::from_secs(2)).ok()?;
    s.set_read_timeout(Some(std::time::Duration::from_secs(3))).ok()?;
    let host = format!("127.0.0.1:{}", crate::admin_port());
    let req = format!(
        "{method} {path} HTTP/1.1\r\nHost: {host}\r\nCookie: couch_admin={}\r\nOrigin: http://{host}\r\nX-Couch-Admin: 1\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        key.trim()
    );
    s.write_all(req.as_bytes()).ok()?;
    let mut resp = String::new();
    s.read_to_string(&mut resp).ok()?;
    if !resp.starts_with("HTTP/1.1 200") {
        return None;
    }
    resp.split_once("\r\n\r\n").map(|(_, body)| body.to_string())
}

pub fn running_version() -> Option<String> {
    let body = admin_request("GET", "/api/version")?;
    serde_json::from_str::<serde_json::Value>(&body).ok()?["version"].as_str().map(str::to_owned)
}

pub fn stop_running_instance() -> Option<InstanceGuard> {
    admin_request("POST", "/api/quit")?;
    for _ in 0..50 {
        std::thread::sleep(std::time::Duration::from_millis(200));
        if let Some(g) = single_instance() {
            return Some(g);
        }
    }
    None
}

// ------------------------------------------------------------------ oturumla başlama

fn autostart_file() -> PathBuf {
    if cfg!(target_os = "macos") {
        home().join("Library/LaunchAgents/io.github.yusufuzun.couchremote.plist")
    } else {
        home().join(".config/autostart/couchremote.desktop")
    }
}

pub fn autostart_enabled() -> bool {
    autostart_file().exists()
}

pub fn set_autostart(enabled: bool) -> Result<()> {
    let path = autostart_file();
    if !enabled {
        let _ = std::fs::remove_file(path);
        return Ok(());
    }
    let exe = current_exe().display().to_string();
    let text = if cfg!(target_os = "macos") {
        format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<plist version=\"1.0\"><dict><key>Label</key><string>io.github.yusufuzun.couchremote</string><key>ProgramArguments</key><array><string>{exe}</string><string>--background</string></array><key>RunAtLoad</key><true/></dict></plist>\n")
    } else {
        format!("[Desktop Entry]\nType=Application\nName=CouchRemote\nExec=\"{exe}\" --background\nX-GNOME-Autostart-enabled=true\n")
    };
    std::fs::create_dir_all(path.parent().ok_or_else(|| anyhow!("yol"))?)?;
    std::fs::write(path, text)?;
    Ok(())
}

// ------------------------------------------------------------------ güvenlik duvarı, ağ profili, kurulum: bu platformlarda yok

pub fn ensure_firewall_rule(_exe: &Path) -> bool {
    true
}

pub fn network_is_public(_lan_ip: &str) -> Option<bool> {
    None
}

pub fn make_network_private(_lan_ip: &str) -> bool {
    false
}

pub fn install() -> Result<PathBuf> {
    Err(anyhow!("Bu platformda kurulum yok; ikiliyi istediğin yere koy"))
}

pub fn uninstall(_external: bool) -> bool {
    false
}
