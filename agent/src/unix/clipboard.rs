//! Pano (metin). Linux: wl-clipboard / xclip / xsel, macOS: pbcopy/pbpaste.
use crate::util::{feed, out};
use anyhow::{anyhow, Result};

pub const MAX_CHARS: usize = 100_000;

pub fn get_text() -> Result<String> {
    let text = if cfg!(target_os = "macos") {
        out("pbpaste", &[])
    } else {
        out("wl-paste", &["-n"]).or_else(|| out("xclip", &["-selection", "clipboard", "-o"])).or_else(|| out("xsel", &["-b", "-o"]))
    };
    text.map(|t| t.chars().take(MAX_CHARS).collect()).ok_or_else(|| anyhow!("Panoda metin yok (xclip/xsel/wl-clipboard kurulu mu?)"))
}

pub fn set_text(text: &str) -> Result<()> {
    let text: String = text.chars().take(MAX_CHARS).collect();
    let ok = if cfg!(target_os = "macos") {
        feed("pbcopy", &[], &text)
    } else {
        feed("wl-copy", &[], &text) || feed("xclip", &["-selection", "clipboard"], &text) || feed("xsel", &["-b", "-i"], &text)
    };
    ok.then_some(()).ok_or_else(|| anyhow!("Pano yazılamadı"))
}
