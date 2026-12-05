//! Linux/macOS ortak yardımcılar: dış komut çalıştırma.
use std::io::Write;
use std::process::{Command, Stdio};

/// Komutu çalıştırır; başarılıysa stdout'u döner (komut yoksa veya hata verirse None)
pub fn out(cmd: &str, args: &[&str]) -> Option<String> {
    let o = Command::new(cmd).args(args).stdin(Stdio::null()).stderr(Stdio::null()).output().ok()?;
    o.status.success().then(|| String::from_utf8_lossy(&o.stdout).trim().to_string())
}

/// stdin'e metin verilen komut (pano yazma)
pub fn feed(cmd: &str, args: &[&str], text: &str) -> bool {
    let Ok(mut c) = Command::new(cmd).args(args).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null()).spawn() else { return false };
    if let Some(mut s) = c.stdin.take() {
        let _ = s.write_all(text.as_bytes());
    }
    c.wait().is_ok_and(|s| s.success())
}

pub fn home() -> std::path::PathBuf {
    std::env::var_os("HOME").map(Into::into).unwrap_or_else(|| ".".into())
}
