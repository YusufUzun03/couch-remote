# Launch adımları (iPhone uygulaması)

Hazır olanlar: iOS workflow (`.github/workflows/ios.yml`), GitHub secret'ları (`APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`), listing metni, inceleme notları, gizlilik/destek sayfaları (`site/`), ekran görüntüleri.
Bundle ID: `io.github.yusufuzun.couchremote`.

Durum: 👤 sen · 🤖 ben yaparım (sen "yap" dersen) · ⚠️ geri alınması zor

## 1. Siteyi yayınla (gizlilik ve destek URL'leri için şart)
1. 👤 GitHub › repo › Settings › Pages › Source: **GitHub Actions**.
2. 🤖 Actions › Pages › Run workflow (`gh workflow run pages.yml`).
3. 🤖 Şu üç adresin 200 döndüğünü doğrula: `.../couch-remote/`, `/privacy.html`, `/support.html`.
   - Repo private ise Pages ücretsiz planda çalışmaz: repoyu public yapmak gerekir (⚠️ indekslenen içerik geri alınamaz; `yayin-oncesi-kontrol.md` listesine bak).

## 2. App Store Connect kaydı
1. 👤 appstoreconnect.apple.com › Apps › **+** › New App: platform iOS, ad (`app-store-listing.md`), dil Turkish, bundle ID `io.github.yusufuzun.couchremote`, SKU serbest (örn. `couchremote-ios`).
2. 👤 Sözleşmeler: Business › Agreements: **Free Apps** sözleşmesi aktif olmalı (ücretsiz uygulama için banka/vergi gerekmez).

## 3. Build'i TestFlight'a yükle
1. 🤖 `gh workflow run ios.yml -f testflight=true`, bitene kadar izle.
2. 👤 Hata "No signing certificate" ise Apple Developer › Certificates'ta Distribution sertifikası yoksa oluşturulması gerekir; log'u bana ver, çözerim.
3. 👤 Build "Processing" bitince App Store Connect › TestFlight'ta görünür. Export compliance sorusu: şifreleme yalnızca standart HTTPS/WSS: "Yes, exempt" (`app-store-listing.md`'de yazılı).
4. 👤 iPhone'a TestFlight'tan kur ve dene (aşağıdaki test listesi).

## 4. iPhone'da test listesi (gerçek cihaz)
- Açılış animasyonu: kanepe → kumanda, sonra eşleştirme ekranı.
- Eşleştirme ekranında **Try demo mode**: Touchpad, Kumanda, Uygulamalar, Aktar, Ayarlar ekranları sorunsuz açılıyor mu.
- Titreşim: Ayarlar › Titreşim açıkken düğmelerde ve ses kaydırıcısında tık hissediliyor mu.
- Klavye çekmecesi, TV imleç alanı, VoiceOver, Wake Lock, hava faresi (PC gerekir, demo kapsamaz).

## 5. Listing'i doldur (App Store Connect › sürüm sayfası)
Metinler hazır: `docs/launch/app-store-listing.md` (TR + EN). 🤖 İstersen alanları tek tek yapıştırılacak sırayla hazırlarım.
1. 👤 Ad, alt başlık, tanıtım metni, açıklama, anahtar kelimeler, destek URL'si, gizlilik URL'si.
2. 👤 Ekran görüntüleri: `docs/launch/screenshots/1320x2868` (6,9") ve `1284x2778` (6,5"). Sırayla 01–06.
3. 👤 App Privacy: **Data Not Collected**.
4. 👤 Yaş derecesi anketi (`app-store-listing.md`). Not: "Unrestricted web access" cevabı hâlâ doğrulanmadı, uygulama uzak web sayfası göstermiyorsa **No**.
5. 👤 Kategori, fiyat: Free, ülkeler: tümü.

## 6. İnceleme notu
1. 👤 App Review Information: iletişim bilgileri, **Sign-in required: No**.
2. 👤 Notes alanına `docs/launch/app-review-notes.md` içindeki metni yapıştır (Demo Mode adımları dolu).
3. 👤 (İsteğe bağlı) Demo video: `app-review-notes.md` sonundaki öneri.

## 7. Gönder
1. 👤 Sürüme TestFlight build'ini bağla (Build › +).
2. 👤 **Add for Review → Submit for Review.** Bunu ben göndermem, sen basarsın.
3. İnceleme genelde 1–2 gün. Reddedilirse mesajı bana ver, cevabı birlikte yazarız.

## 8. Yayından sonra
- 🤖 Mağaza bağlantısını `site/index.html` içindeki `APP_STORE_URL` sabitine yaz, Pages'i yeniden çalıştır.
- 🤖 Windows `CouchRemote.exe` release'i (`CLAUDE.md` › Yayın) ayrı iş: iPhone uygulaması PC programı olmadan tam çalışmaz, App Review notunda bu indirme adresi geçiyor, o adres yayında olmalı.

## Açık riskler (doğrulanmadı)
- Swift demo girişi hiç derlenmedi (Mac yok); ilk derleme GitHub Actions'ta olacak.
- İmzalı export'ta sertifika hatası çıkabilir.
- Gerçek iPhone testleri yapılmadı (yukarıdaki liste).
