CouchRemote turns your iPhone into a touchpad, keyboard and media remote for your PC. Nothing runs in the cloud, there is no account: pairing and traffic stay on your home network.

## What's new in 0.13.2
- **Update notice:** the PC program checks GitHub for a newer release (30 s after start, then once a day) and shows a notification. The tray menu has a new "Check for updates..." item. Downloading stays manual; running the new file updates the existing install. To turn the check off, set the environment variable `COUCH_NO_UPDATE_CHECK`. It contacts `api.github.com` only.
- **Linux and macOS builds (beta):** see below. The Windows build is unchanged.

## Download and verify
- `CouchRemote.exe`: Windows 10/11, 64-bit. Double-click it; it installs itself for the current user.
- `CouchRemote-macos-arm64.tar.gz`: macOS on Apple Silicon (M1 or newer). **Beta.**
- `CouchRemote-linux-x86_64.tar.gz`: Linux, 64-bit. **Beta.**
- SHA-256 of the exe: `<SHA256>` (all hashes are in `SHA256SUMS.txt`; compare with `Get-FileHash CouchRemote.exe` in PowerShell or `sha256sum`).
- Build provenance: every file is built by this repository's GitHub Actions workflow from the tagged source and carries a signed attestation. Check it with `gh attestation verify <file> --repo YusufUzun03/couch-remote`.
- **Nothing is code-signed yet.** Windows SmartScreen shows "Windows protected your PC": choose **More info > Run anyway**.

## Mac and Linux (beta)
These builds compile and pass the unit tests in CI, but they have **not been tested by hand on a real Mac or Linux machine**. Expect rough edges.
- **macOS:** unpack with `tar -xzf`, then remove the download quarantine: `xattr -d com.apple.quarantine CouchRemote`, and run `./CouchRemote`. Grant Accessibility (mouse and keyboard control) and Screen Recording (screenshots) in System Settings. Intel Macs are not built.
- **Linux:** needs an X11 session (mouse and keyboard control most likely does not work under Wayland), the `libxdo` package, `zenity` for dialogs, and a system tray (GNOME needs an AppIndicator extension).
- No self-install on these systems: the binary runs from where you put it. "Start at login" is available from the tray menu.

## First run
1. Run the file and, on Windows, approve the one-time firewall prompt (private networks only).
2. Open the "Connect your phone" page on the PC and scan the QR code with the iPhone camera.
3. Follow the setup page on the phone (install the small certificate profile, about 2 minutes), then add the app to your Home Screen, or use the CouchRemote iPhone app.

Step-by-step guide: [INSTALL.md](https://github.com/YusufUzun03/couch-remote/blob/main/INSTALL.md) (Turkish: [KURULUM.md](https://github.com/YusufUzun03/couch-remote/blob/main/KURULUM.md)).

## Known limits (please read)
- Windows is the only fully tested PC platform.
- Samsung and Android TV remotes were tested against simulated TVs only. LG webOS is the best-tested TV path.
- WebRTC (low latency) is experimental and off by default.
- No lock-screen PIN entry, no live screen preview, no multi-PC yet.
- iPhone-side behavior (touch feel, Wake Lock, certificate profile) is verified by hand on a few devices.

## Security
The local certificate is name-constrained to your PC, phones are paired once with a key (no passwords), the admin page is local-only, and on Windows private keys are protected with DPAPI. Details and threat model: [SECURITY.md](https://github.com/YusufUzun03/couch-remote/blob/main/SECURITY.md). Found a problem? Open a GitHub issue or use the repository's security advisory form.

MIT licensed. Third-party licenses: [THIRD-PARTY-LICENSES.md](https://github.com/YusufUzun03/couch-remote/blob/main/THIRD-PARTY-LICENSES.md).
