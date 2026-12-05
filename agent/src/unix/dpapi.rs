//! Linux/macOS'ta DPAPI karşılığı yok: değerler yalnızca base64 kodlanır; koruma veri klasörünün izinlerine (0700) dayanır.
//! shortcut: diskte düz metin sayılır, işletim sistemi anahtarlığı (libsecret/Keychain) gelince değiştir.
use anyhow::Result;
use base64::{engine::general_purpose::STANDARD as B64, Engine};

pub fn protect(data: &[u8]) -> Result<String> {
    Ok(B64.encode(data))
}

pub fn unprotect(encoded: &str) -> Result<Vec<u8>> {
    Ok(B64.decode(encoded)?)
}

pub fn protect_str(s: &str) -> Result<String> {
    protect(s.as_bytes())
}

pub fn unprotect_str(encoded: &str) -> Result<String> {
    Ok(String::from_utf8(unprotect(encoded)?)?)
}
