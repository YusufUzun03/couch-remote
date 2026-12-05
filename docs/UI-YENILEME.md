# CouchRemote arayüz yenileme planı (onaylandı, uygulamada)

Onay: 2026-12-04 (savvy-flow başlatıldı). Görsel referans: `docs/tasarim/ui-v2.html` (kaynak `ui-v2.src.html`, `python build.py`). Kodla prototip çelişirse prototip kazanır; tokenlar, boşluklar ve metinler oradan alınır. Özellik kapsamı bölüm 7'de, App Store yayın hattı bölüm 8'de.

Tarih: 2026-12-04. Kapsam: tüm ekranlar. Hedef: daha güzel, daha az dokunuşla kullanım, daha hızlı. `KARARLAR.md` kısıtları geçerli (düz siyah OLED, tek vurgu rengi, cam yalnız tab bar/üst bar/sheet).

## 1. Tespitler (uygulamayı baştan tarayınca)

**Gezinme**
- 5 sekmenin ikisi (Touchpad, Klavye) aynı iş: Klavye ekranında mini touchpad var. Kullanıcı hangisine gireceğini düşünmek zorunda.
- Güç/sahneler Ayarlar içinde gömülü; günde birkaç kez kullanılan şey 2 dokunuş + liste taraması uzakta.
- Üstte iki ayrı kontrol (cihaz hapı, dişli) var, ama durum bilgisi (gecikme, zamanlayıcı) küçük ve dağınık.

**Ekranlar**
- Touchpad: alan büyük ama boş; mod seçici ve "?" üstte, tık düğmeleri en altta; ipucu tek satır, okunmuyor.
- Klavye: touchpad + yazı kutusu + tuş şeridi + klavye tek ekranda sıkışık; "Tuşlar / Metin çubuğu" ne yaptığını anlatmıyor.
- Kumanda: PC ve TV kumandası aynı görünümde; TV tarafı 8 bölümlük uzun kaydırma (D-pad, transport, ses, uygulamalar, girişler, link, yaz, imleç). Alt yarı düzensiz.
- Uygulamalar: arama + son kullanılanlar + hızlı başlat + oyunlar + pencereler + tüm liste: 6 blok, öncelik yok.
- Aktar: ekran görüntüsü, pano, dosya alt alta; pano kartı 2 yönlü ama yön seçici anlaşılmıyor.

**Ayarlar / sheet'ler**
- Ayarlar tek sheet'te ~25 satır, 9 başlık. Bulmak zor; aranabilir değil, alt sayfa yok.
- Sheet'lerde metin duvarları (TV, Siri, Sahneler, Sorun giderici). İlk kullanımda okunmuyor, sonra yer kaplıyor.
- Tema/aksan/dil/yatak modu birbirinden ayrı satırlar; önizleme yok.

**Teknik borç (performans)**
- 3 üst üste binen CSS (app, ui, design ≈ 107 KB) + 117 KB tek app.js + 59 KB i18n. İlk açılışta hepsi parse ediliyor; TV, tur, maskot, hava faresi lazy değil.
- Boş durum / hata / yükleme durumları ekrana göre tutarsız (iskelet sadece Uygulamalar'da).

## 2. Yeni bilgi mimarisi (öneri)

```
Üst çubuk:  [PC ▾ ● 12 ms]                      [⏻ Güç] [⚙]
Sekmeler:   Touchpad · Kumanda · Uygulamalar · Aktar      (4 sekme)
```
- **Klavye ayrı sekme olmaktan çıkar**: Touchpad ekranının altında tek dokunuşla açılan klavye çekmecesi (Tuşlar / Yazı, ikisi ikon+etiketli). Touchpad hiç gizlenmez; Kumanda ekranında da aynı çekmece açılabilir.
- **Güç üst çubuğa**: ⏻ tek dokunuş → küçük menü (Ekranı kapat, Kilitle, Uyut, Sahneler…). Zamanlayıcı pill'i ile birleşir.
- **Ayarlar iki katmanlı**: ana liste 6 satır (Touchpad, Klavye, Görünüm, Davranış, Cihazlar ve TV, Hakkında); her biri kendi sayfasına açılır. Üstte arama yok (gereksiz), ama sık kullanılanlar ilk sırada.
- **Kumanda**: PC / TV segmenti üstte; TV tarafı parçalı: ana kumanda ekranda, "Uygulamalar / Girişler / Yaz / İmleç" ikinci sheet'te.
- **Uygulamalar**: tek odak: arama + son kullanılanlar şeridi + (Pencereler | Başlat) segmenti; "tüm uygulamalar" alfabetik, ayırıcı harflerle.
- **Aktar**: üstte 3 büyük eylem karosu (Ekran görüntüsü, Pano, Dosya); pano ve dosya kendi sheet'inde açılır, sayfa kısalır.

## 3. Tasarım sistemi (temel iş)

- Tek `styles.css`: renk/boşluk/tür/hareket token'ları (`--space-1..6`, `--radius-s/m/l`, `--ease`, `--dur-fast/med`). 3 dosya silinir; hedef ≤ 60 KB.
- Tür ölçeği: 5 boyut (title 28, headline 20, body 17, caption 13, micro 11), SF sistem fontu.
- Dokunma hedefi ≥ 44 px, tek elle erişim için ana eylemler alt yarıda.
- Hareket: sheet'lerde yay (spring) benzeri 280 ms eğri, düğme basılı durumu 90 ms, `prefers-reduced-motion` desteği.
- Boş / yükleme / hata durumu için tek bileşen seti (iskelet, boş ekran, satır içi hata).
- Aksan rengi tüm etkileşimlerde tek; durum renkleri (yeşil/kırmızı) yalnız durum noktası ve uyarılarda.

## 4. Özellik listesi (karar bekleyen)

Reddedilenler (gamepad, DuckDNS, relay, canlı ekran önizleme, makro editörü, TV tarafı uygulama) **yok**.

| # | Özellik | Neden | Maliyet |
|---|---|---|---|
| F1 | Üst çubukta tek dokunuşla güç menüsü | Sık iş, şimdi 3 adım | Düşük |
| F2 | Klavye çekmecesi + sabit kısayol şeridi (kopyala, yapıştır, geri al, Alt+Tab, görev yöneticisi; sabit liste, düzenleyici yok) | Telefondan en çok gereken tuşlar | Orta |
| F3 | Pano geçmişi (son 5 kayıt, dokun-kopyala) | Telefon↔PC pano akışı | Düşük |
| F4 | Aktar: PC → telefon dosya (PC'den "telefona gönder" ile indirme) | Aktar tek yönlü | Orta (Rust) |
| F5 | Bağlantı kalitesi göstergesi (renkli gecikme, zayıf Wi-Fi uyarısı) | Takılmanın nedeni görünür | Düşük |
| F6 | Kumandada medya "şu an çalıyor" kartı büyür (kapak, ilerleme) ve kilit ekranı yerine ekranda kalır | Kumanda ekranının asıl amacı | Orta |
| F7 | Cihaz bazlı otomatik ekran (TV seçiliyse Kumanda, PC seçiliyse Touchpad) | Plan v3 "doğru ekran kendiliğinden" | Düşük |
| F8 | Ayarlarda canlı tema/aksan önizlemesi | Görünüm ayarı körlemesine | Düşük |
| F9 | Dokunma geri bildirimi seviyesi (kapalı/hafif/güçlü) | Titreşim şimdi aç/kapa | Düşük |
| F10 | İlk açılış kontrol listesi (eşleş → ana ekrana ekle → TV ekle) | Tur uzun; yarım kalanlar için | Orta |

Ertelenenler (önceki karar): sesli komut, çoklu monitör geçişi, "TV'ye geç", çoklu PC.

## 5. Uygulama planı (savvy-flow)

Sıra bağımlılığa göre; her görev kendi commit'i. Tasarım kararları orkestratörde (bende), işçiler sadece uygular. Push yok.

| # | Görev | Katman | Bağımlı |
|---|---|---|---|
| 1 | Tasarım sistemi ve native kabuk: tek `styles.css` + token'lar, eski 3 CSS birleşir, viewport kilidi | Careful | — |
| 2 | `app.js` parçalama: ES modülleri; TV/tur/maskot/hava lazy yükleme | Heavy | 1 |
| 3 | Gezinme: 4 sekme, üst çubuk, güç menüsü, cihaza göre açılış ekranı (F1, F7) | Careful | 2 |
| 4 | Touchpad, klavye çekmecesi, kısayol şeridi, sheet sistemi (F2) | Careful | 3 |
| 5 | Kumanda: PC/TV segmenti, TV parçalı sheet'ler, çalıyor kartı | Careful | 3 |
| 6 | Uygulamalar ve Aktar düzeni, pano geçmişi (F3) | Medium | 3 |
| 7 | Ayarlar alt sayfaları, canlı görünüm önizlemesi, bağlantı kalitesi (F5, F8) | Medium | 3 |
| 8 | Durumlar, hareket, erişilebilirlik, açık tema, dar ekran, iPad ve yatay | Medium | 4–7 |
| 9 | i18n-en, `sw.js` sürüm, `ui-test`, ekran görüntüleri | Light | 8 |
| 10 | App Review hazırlığı: demo modu (PC olmadan gezilebilir) | Careful | 8 |
| 11 | Yasal ve mağaza metinleri: gizlilik, destek, listeleme (TR+EN), review notları | Medium | — |
| 12 | Mağaza ekran görüntüleri üreteci (WebKit, iPhone boyutları) | Medium | 9, 10 |
| 13 | iOS kabuğu ve CI: sürüm, gizlilik manifesti, yükleme hattı | Medium | 10 |

Her görev sonrası: `npm --prefix tools run ui`, preview'da koyu/açık/dar ekran görüntüsü; Rust değişirse `cargo test` + clippy. Ekran görüntülerini sana ben atarım. Gerçek cihazda test edilmesi gerekenler (dokunma hissi, Wake Lock, titreşim) ayrıca işaretlenir.

## 7. Kapsam kararları (tur 2-4, prototipte onaylandı)

**Bu sürümde (yalnız web arayüzü, ajan değişmez):** native kabuk (viewport kilidi, safe-area, 44 px hedefler, `#app` 480/640 px ortada), yapışkan alt kumanda şeridi, yerleşik klavye, alt sayfalı ayarlar, cihaz sheet'i, ilk açılış, Sahneler/Jestler, yatay ve iPad düzeni, F1, F2, F3, F5, F7, F8.

**Sonraki sürüm (Rust/ajan veya iOS native gerekir, prototipte var ama kodlanmayacak):** Siri kestirmeleri ve widget (Swift App Intents), uygulamaya göre ses profili, film bitince uyut zamanlayıcısı, PC→telefon dosya (F4), kısayol yerine Oynatıcı çipleri (altyazı/ses/kalite/hız), parlaklık ve gece ışığı, PC uyuyor + Uyandır (WoL), misafir kodu + QR, eşleşmiş telefonlar, F10. Bunlar ajan tarafı olmadan çalışmayan düğme olur; ekleme.

## 8. App Store yayın hattı

Mevcut: App Store Connect kaydı "CouchRemote for PC", bundle `io.github.yusufuzun03.couchremote`, TestFlight build 2 gerçek iPhone'da çalıştı, CI (`.github/workflows/ios.yml`) imzalayıp yüklüyor, secret'lar tanımlı. Apple Developer üyeliği zaten var: yeni ücret yok.

**Ben yaparım (dosya/kod):** demo modu (App Review'cu PC'siz uygulamayı gezebilsin; 2.1/4.2 ret riski), review notları, gizlilik politikası ve destek sayfası (`site/`, Pages), TR+EN listeleme metni, anahtar kelimeler, yaş derecelendirme ve App Privacy cevapları (kopyala-yapıştır hazır), ekran görüntüleri (6.9" 1320x2868 ve 6.5"), sürüm/build numarası, gizlilik manifesti, CI yükleme çalıştırması için komutlar, `APP_STORE_URL` güncellemesi.

**Sen yaparsın (hesaba bağlı, devredemem):** App Store Connect'te oturum açmak, sözleşme/vergi/banka formları (ücretsiz uygulamada gerekmeyebilir, ASC söyler), App Privacy ve yaş formunu hazır cevaplarla doldurmak ya da bana tarayıcı panelinde oturum açıp doldurtmak, build'i sürüme bağlamak, **"İncelemeye gönder" düğmesi** (onayını ben sormadan basmam), App Review sorusu gelirse yanıt onayı. Gerçek iPhone testi: demo modu, kamera/yerel ağ izinleri, ekran boyutları.

Sıra: 8 bitince build 3+ TestFlight'a → sen iPhone'da dene → listeleme/ekran görüntüsü yüklenir → incele → gönder. Red gelirse gerekçe okunup düzeltilir.

## 6. Riskler

- Klavye sekmesini kaldırmak alışkanlığı bozar; çekmece iyi olmazsa geri alınabilir (tek commit).
- app.js parçalama en riskli iş; `ui-test` + smoke şart, görev 2'yi tek başına yayınlamadan doğrula.
- Eski kullanıcıların kayıtlı ayarları (`localStorage` anahtarları) korunmalı; anahtar adı değişmez.
