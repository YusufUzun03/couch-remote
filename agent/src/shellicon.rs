//! Shell icons for the phone's app lists: the same picture Explorer shows for an .exe, a Start menu shortcut
//! or a Store app ("shell:AppsFolder\..."). Returned as a small PNG data: URL.
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use windows::core::HSTRING;
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::{DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HGDIOBJ};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY};

const SIDE: i32 = 64;

/// `target` is a file path or a shell:AppsFolder path, taken from the agent's own lists (never from the phone).
pub fn png(target: &str) -> Option<String> {
    unsafe {
        // Already initialised on this thread (S_FALSE) or in another mode is fine
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let item: IShellItemImageFactory = SHCreateItemFromParsingName(&HSTRING::from(target), None).ok()?;
        let hbmp = item.GetImage(SIZE { cx: SIDE, cy: SIDE }, SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK).ok()?;
        let rgba = bitmap_rgba(hbmp);
        let _ = DeleteObject(HGDIOBJ(hbmp.0));
        let (w, h, px) = rgba?;
        let mut out = Vec::with_capacity(4096);
        let mut enc = png::Encoder::new(&mut out, w, h);
        enc.set_color(png::ColorType::Rgba);
        enc.set_depth(png::BitDepth::Eight);
        enc.write_header().ok()?.write_image_data(&px).ok()?;
        Some(format!("data:image/png;base64,{}", B64.encode(out)))
    }
}

unsafe fn bitmap_rgba(hbmp: windows::Win32::Graphics::Gdi::HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
    unsafe {
        let mut bm = BITMAP::default();
        if GetObjectW(HGDIOBJ(hbmp.0), size_of::<BITMAP>() as i32, Some(&mut bm as *mut _ as *mut _)) == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0 {
            return None;
        }
        let (w, h) = (bm.bmWidth, bm.bmHeight);
        let mut info = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, biCompression: BI_RGB.0, ..Default::default() }, ..Default::default() };
        let mut px = vec![0u8; (w * h * 4) as usize];
        let dc = GetDC(None);
        let lines = GetDIBits(dc, hbmp, 0, h as u32, Some(px.as_mut_ptr() as *mut _), &mut info, DIB_RGB_COLORS);
        ReleaseDC(None, dc);
        if lines == 0 {
            return None;
        }
        // BGRA -> RGBA; an icon with no alpha channel at all is shown opaque
        #[allow(clippy::chunks_exact_to_as_chunks)] // as_chunks needs a newer toolchain than the CI/release one may have
        let opaque = px.chunks_exact(4).all(|p| p[3] == 0);
        #[allow(clippy::chunks_exact_to_as_chunks)]
        for p in px.chunks_exact_mut(4) {
            p.swap(0, 2);
            if opaque {
                p[3] = 255;
            }
        }
        Some((w as u32, h as u32, px))
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn notepad_icon_is_a_png() {
        let src = std::env::var("ICON_SRC").unwrap_or_else(|_| r"C:\Windows\System32\notepad.exe".into());
        let url = super::png(&src).expect("icon");
        assert!(url.starts_with("data:image/png;base64,"));
        assert!(url.len() > 300);
        if let Ok(p) = std::env::var("ICON_DUMP") {
            use base64::{engine::general_purpose::STANDARD as B64, Engine};
            std::fs::write(p, B64.decode(&url["data:image/png;base64,".len()..]).unwrap()).unwrap();
        }
    }
}
