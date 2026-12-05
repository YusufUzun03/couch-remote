# App Review notes: CouchRemote for PC

Paste the text in the box below into "Notes" under App Review Information in App Store Connect. Sign-in required: **No** (leave the demo account fields empty).

Before submitting: replace `1. Launch the app. On the first screen ("Connect to your PC") tap "Try demo mode".
2. The app opens with sample data and a local fake PC (top bar shows "Demo"). Nothing is sent over the network and nothing is stored.
3. Tabs at the bottom: Touchpad (drag area, Left/Right click, Keyboard, Air mouse), Remote (media controls, volume, PC / TV switch), Apps (launcher, open windows, games), Share (screenshot, clipboard).
4. Top right: the power button opens the power menu; the gear opens Settings.
5. To leave, open Settings (gear) and tap "End demo", which returns to the first screen.
Note: in demo mode, sending files and some PC-only actions are disabled, since there is no PC.` with the exact Demo Mode steps once the Demo Mode task is done, and attach the demo video link or file (see the end of this file).

```
CouchRemote for PC is a remote control for a Windows PC. The iPhone app is the controller; it pairs with a free companion program (CouchRemote.exe) that runs on the user's Windows PC and is downloaded from https://yusufuzun03.github.io/couch-remote/ . Because this app depends on a Windows program, it cannot show its full function without a PC. To let you evaluate it without one, the app includes a Demo Mode.

NO LOGIN
There is no account, sign-in or registration. No demo credentials are needed.

HOW TO EXPLORE WITHOUT A PC (DEMO MODE)
1. Launch the app. On the first screen ("Connect to your PC") tap "Try demo mode".
2. The app opens with sample data and a local fake PC (top bar shows "Demo"). Nothing is sent over the network and nothing is stored.
3. Tabs at the bottom: Touchpad (drag area, Left/Right click, Keyboard, Air mouse), Remote (media controls, volume, PC / TV switch), Apps (launcher, open windows, games), Share (screenshot, clipboard).
4. Top right: the power button opens the power menu; the gear opens Settings.
5. To leave, open Settings (gear) and tap "End demo", which returns to the first screen.
Note: in demo mode, sending files and some PC-only actions are disabled, since there is no PC.

HOW IT WORKS WITH A PC (for reference)
1. On a Windows 10/11 PC, download and run CouchRemote.exe from the page above. It shows a pairing QR code.
2. In the app, tap Scan QR code and point the camera at it. The phone pairs once and then reconnects automatically on the home network.
3. The phone then works as a touchpad, keyboard and media remote, and can move clipboard text and files to the PC.

PERMISSIONS
- Camera (NSCameraUsageDescription): used only to scan the pairing QR code shown on the user's PC. Frames are processed on the device; nothing is recorded, stored or sent. The user can instead type the PC name manually.
- Local Network (NSLocalNetworkUsageDescription): used only to connect to the CouchRemote program on the user's PC over their home network. The app does not scan or contact other devices.

PRIVACY (Guideline 5.1.1)
The app collects no data. There is no developer server, no analytics, no advertising and no third-party SDK. Pairing information (PC address and key) is stored on the device only. Clipboard text and files travel between the user's own phone and PC, only when the user triggers it, over the local network. Privacy policy: https://yusufuzun03.github.io/couch-remote/privacy.html . App Privacy answer: Data Not Collected.

FUNCTIONALITY (Guideline 4.2)
The app is not a website wrapper. It is a native shell that provides QR scanning with the camera, trusted pairing with the user's PC (it stores the PC's local certificate authority on the device and checks the connection against it) and the full touch, keyboard, media, power, clipboard and file controls used with the PC program. It is the iPhone half of a two-part product and is useful only together with the PC program, like other companion apps for hardware or desktop software.

OTHER
- Free, no in-app purchases, no subscriptions. An optional support link (GitHub Sponsors) opens in the browser and is not a purchase of digital content or features.
- Encryption: only the system's TLS/WebRTC; ITSAppUsesNonExemptEncryption is false.
- Support: https://yusufuzun03.github.io/couch-remote/support.html

If anything is unclear or you need a different way to evaluate the app, please reply in App Store Connect and we will respond quickly.
```

## Demo video suggestion

Attach a 60 to 90 second screen recording (App Review Information allows an attachment, or add a link in the notes):

1. Show the PC screen with the CouchRemote program and its pairing QR code (a few seconds).
2. Phone: open the app, tap Scan QR code, show the camera permission prompt and the scan. Show the Local Network prompt being accepted.
3. Use the touchpad and see the PC cursor move (picture-in-picture or a second camera angle), then type a word with the keyboard.
4. Open the media remote with something playing and pause it; change the volume.
5. Send a clipboard text to the PC and show it pasted.
6. End with Demo Mode: launch it with no PC and walk through the same screens, so the reviewer sees what they will see.

Keep it free of personal data (no real PC name, Wi-Fi name or private files on screen).

## Open items

- Demo Mode steps: fill `1. Launch the app. On the first screen ("Connect to your PC") tap "Try demo mode".
2. The app opens with sample data and a local fake PC (top bar shows "Demo"). Nothing is sent over the network and nothing is stored.
3. Tabs at the bottom: Touchpad (drag area, Left/Right click, Keyboard, Air mouse), Remote (media controls, volume, PC / TV switch), Apps (launcher, open windows, games), Share (screenshot, clipboard).
4. Top right: the power button opens the power menu; the gear opens Settings.
5. To leave, open Settings (gear) and tap "End demo", which returns to the first screen.
Note: in demo mode, sending files and some PC-only actions are disabled, since there is no PC.`.
