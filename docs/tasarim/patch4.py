p='ui-v2.src.html'
s=open(p,encoding='utf8').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70])
    s=s.replace(a,b)

# CSS
rep('</style>','''.rchips{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.rchips button{height:34px;padding:0 14px;border-radius:17px;background:var(--s2);font-size:13px;font-weight:600;color:var(--tx)}
.rchips button:active{transform:scale(.96);background:var(--s3)}
.pcode{text-align:center;padding:14px 0 4px}
.pcode b{display:block;font-size:44px;letter-spacing:.16em;font-weight:700;font-variant-numeric:tabular-nums;margin-left:.16em}
.pcode small{color:var(--tx2);font-size:13px}
.qr{width:148px;height:148px;margin:14px auto 18px;border-radius:16px;background:#fff;padding:12px}
.qr svg{width:100%;height:100%;display:block}
.mini{height:32px;padding:0 14px;border-radius:16px;font-size:13px;font-weight:600;background:var(--s3);color:var(--tx);margin-left:auto}
.mini.bad{color:var(--bad)}
.mini.acc{color:var(--acc)}
.bigbtn{width:100%;height:46px;border-radius:23px;margin:4px 0 8px;font-size:16px}
</style>''')

# Kumanda: player chips (6)
rep('''<div class="trio"><button><svg class="i s"><use href="#i-back"/></svg>Geri</button><button><svg class="i s"><use href="#i-fullscreen"/></svg>Tam ekran</button><button><svg class="i s"><use href="#i-house"/></svg>Masaüstü</button></div>
      </div>''','''<div class="trio"><button><svg class="i s"><use href="#i-back"/></svg>Geri</button><button><svg class="i s"><use href="#i-fullscreen"/></svg>Tam ekran</button><button><svg class="i s"><use href="#i-house"/></svg>Masaüstü</button></div>
        <div class="cap">Oynatıcı</div>
        <div class="rchips"><button>Altyazı</button><button>Ses dili</button><button>Kalite</button><button>Hız 1×</button><button>Sinema modu</button></div>
      </div>''')

# Offline ids (7)
rep('<h2>PC\'ye ulaşılamıyor</h2>','<h2 id="oh">PC\'ye ulaşılamıyor</h2>')
rep('<p>Salon PC kapalı olabilir ya da başka bir Wi-Fi ağındasın.</p>','<p id="op">Salon PC kapalı olabilir ya da başka bir Wi-Fi ağındasın.</p>')
rep('<div class="row"><button class="btn">Tekrar dene</button>','<div class="row"><button class="btn" id="ob">Tekrar dene</button>')

# Power menu: timer (3)
rep('''<button data-open="scenes"><svg class="i s"><use href="#i-tv"/></svg>Sahneler''','''<button data-open="timer"><svg class="i s"><use href="#i-timer"/></svg>Zamanlayıcı<small style="margin-left:auto;color:var(--acc);font-size:13px">Film bitince</small></button>
  <button data-open="scenes"><svg class="i s"><use href="#i-tv"/></svg>Sahneler''')

# Mixer -> sound & screen (2, 8)
rep('<b>Uygulama sesleri</b>','<b>Ses ve ekran</b>')
rep('''<div class="grp"><div><span class="sq g"><svg class="i"><use href="#i-vol-down"/></svg></span><span class="t">Ses çıkışı</span><small>Hoparlör</small><svg class="i xs cv"><use href="#i-chevron"/></svg></div></div>
  </div>''','''<div class="grp"><div><span class="sq g"><svg class="i"><use href="#i-vol-down"/></svg></span><span class="t">Ses çıkışı</span><small>Hoparlör</small><svg class="i xs cv"><use href="#i-chevron"/></svg></div></div>
    <div class="cap">Uygulama açılınca ses</div>
    <div class="grp">
      <div><svg class="ap"><use href="#a-netflix"/></svg><span class="t">Netflix</span><small>40</small><span class="sw on"></span></div>
      <div><svg class="ap"><use href="#a-spotify"/></svg><span class="t">Spotify</span><small>55</small><span class="sw on"></span></div>
      <div style="color:var(--acc)"><span class="sq" style="background:var(--acc-soft);color:var(--acc)"><svg class="i"><use href="#i-add"/></svg></span><span class="t">Profil ekle</span></div>
    </div>
    <div class="cap">Ekran</div>
    <div class="grp"><div class="rowsl"><div class="lh"><span class="t">Parlaklık</span><small id="o-Par">70</small></div><div class="slider m" data-drag data-out="#o-Par"><i style="width:70%"></i></div></div><div><span class="t">Gece ışığı</span><span class="sw"></span></div></div>
  </div>''')

# Clip: open link (4)
rep('''<div class="card"><div class="clip"><p>https://couch-remote.lokma.workers.dev</p><button class="btn">Al</button></div></div>
    <div class="cap">Telefondan gönder</div>''','''<div class="card"><div class="clip"><p>https://couch-remote.lokma.workers.dev</p><button class="btn">Al</button></div></div>
    <div class="rchips" style="margin-top:10px"><button>PC'de aç</button><button>Telefonda kopyala</button></div>
    <p class="note" style="margin:8px 4px 0">Bağlantı algılandı.</p>
    <div class="cap">Telefondan gönder</div>''')

# File: two directions (5)
rep('''<div class="body">
    <div class="drop">''','''<div class="body">
    <div class="seg g" id="fseg" style="margin:0 0 16px"><button class="on" data-f="up">Telefondan PC'ye</button><button data-f="down">PC'den telefona</button></div>
    <div id="f-up"><div class="drop">''')
rep('''<div class="list"><div><span class="fic"><svg class="i s"><use href="#i-photo"/></svg></span><span class="tx"><b>IMG_4021.jpg</b><small>2,4 MB · bugün 21:08</small></span><svg class="i xs" style="color:var(--ok)"><use href="#i-check"/></svg></div></div>
  </div>
</section>''','''<div class="list"><div><span class="fic"><svg class="i s"><use href="#i-photo"/></svg></span><span class="tx"><b>IMG_4021.jpg</b><small>2,4 MB · bugün 21:08</small></span><svg class="i xs" style="color:var(--ok)"><use href="#i-check"/></svg></div></div>
    </div>
    <div id="f-down" style="display:none">
      <div class="drop"><span class="bd"><svg class="i l"><use href="#i-download"/></svg></span><b style="color:var(--tx);font-size:16px">PC'den gönder</b>PC'de bir dosyaya sağ tık, "Telefona gönder" seç. Burada görünür.</div>
      <div class="cap" style="margin-top:0">Bekleyenler</div>
      <div class="list">
        <div><span class="fic"><svg class="i s"><use href="#i-folder"/></svg></span><span class="tx"><b>sunum-final.pptx</b><small>12 MB · 2 dk önce</small></span><button class="mini acc">İndir</button></div>
        <div><span class="fic"><svg class="i s"><use href="#i-photo"/></svg></span><span class="tx"><b>ekran-0412.png</b><small>1,1 MB · 1 sa önce</small></span><button class="mini acc">İndir</button></div>
      </div>
    </div>
  </div>
</section>''')

# Settings rows (1, 9, 10)
rep('''<div><span class="sq g"><svg class="i"><use href="#i-remote"/></svg></span><span class="t">Siri ve Kestirmeler</span><svg class="i xs cv"><use href="#i-chevron"/></svg></div>''','''<div data-open="shortcuts"><span class="sq g"><svg class="i"><use href="#i-remote"/></svg></span><span class="t">Siri ve Kestirmeler</span><svg class="i xs cv"><use href="#i-chevron"/></svg></div>
        <div data-open="guest"><span class="sq o"><svg class="i"><use href="#i-lock"/></svg></span><span class="t">Misafir erişimi</span><small>Kapalı</small><svg class="i xs cv"><use href="#i-chevron"/></svg></div>
        <div data-open="phones"><span class="sq k"><svg class="i"><use href="#i-transfer"/></svg></span><span class="t">Eşleşmiş telefonlar</span><small>2</small><svg class="i xs cv"><use href="#i-chevron"/></svg></div>''')

# New sheets
rep('<div id="hud">','''<section class="sheet" id="shortcuts">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Siri ve Kestirmeler</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="cap" style="margin-top:0">Kestirme olarak ekle</div>
    <div class="grp">
      <div class="dvc"><span class="sq o"><svg class="i"><use href="#i-play"/></svg></span><span class="tx"><b>Film modu</b><small>"Hey Siri, film modu"</small></span><button class="mini acc">Ekle</button></div>
      <div class="dvc"><span class="sq g"><svg class="i"><use href="#i-display-off"/></svg></span><span class="tx"><b>Ekranı kapat</b><small>Tek dokunuş</small></span><button class="mini acc">Ekle</button></div>
      <div class="dvc"><span class="sq k"><svg class="i"><use href="#i-mute"/></svg></span><span class="tx"><b>Sesi sustur</b><small>Tek dokunuş</small></span><button class="mini acc">Ekle</button></div>
      <div class="dvc"><span class="sq p"><svg class="i"><use href="#i-sleep"/></svg></span><span class="tx"><b>PC'yi uyut</b><small>Tek dokunuş</small></span><button class="mini acc">Ekle</button></div>
    </div>
    <div class="cap">Ana ekran widget'ı</div>
    <div class="card" style="padding:14px"><div style="display:flex;justify-content:space-around"><span class="rb" style="width:52px;height:52px;border-radius:26px;display:grid;place-items:center;background:var(--s3)"><svg class="i"><use href="#i-play"/></svg></span><span class="rb" style="width:52px;height:52px;border-radius:26px;display:grid;place-items:center;background:var(--s3)"><svg class="i"><use href="#i-mute"/></svg></span><span class="rb" style="width:52px;height:52px;border-radius:26px;display:grid;place-items:center;background:var(--s3)"><svg class="i"><use href="#i-power"/></svg></span></div></div>
    <p class="note" style="margin:8px 4px 0">Widget iOS sınırı nedeniyle yalnız kestirme olarak çalışır.</p>
  </div>
</section>

<section class="sheet" id="timer">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Zamanlayıcı</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="card" style="padding:14px 16px"><b style="font-size:16px">Film bitince uyut</b><div style="color:var(--tx2);font-size:13px;margin-top:3px">Dune: Part Two · 1 sa 24 dk kaldı</div></div>
    <div class="grp" style="margin-top:12px"><div><span class="t">Film bitince</span><span class="sw on"></span></div></div>
    <div class="cap">Ya da süre ver</div>
    <div class="seg g" style="margin:0 0 18px"><button>15 dk</button><button class="on">30 dk</button><button>1 sa</button><button>2 sa</button></div>
    <div class="cap" style="margin-top:0">Süre dolunca</div>
    <div class="seg g" style="margin:0 0 8px"><button class="on">Uyut</button><button>Ekranı kapat</button><button>Kapat</button></div>
  </div>
</section>

<section class="sheet" id="guest">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Misafir erişimi</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="pcode"><b>482 917</b><small>14:52 sonra geçersiz · tek kullanım</small></div>
    <div class="qr" id="qr"></div>
    <div class="grp">
      <div><span class="t">Yetki</span><small>Yalnız Kumanda</small></div>
      <div><span class="t">Dosya ve ayarlar</span><small>Kapalı</small></div>
      <div><span class="t">Süre</span><small>15 dk</small><svg class="i xs cv"><use href="#i-chevron"/></svg></div>
    </div>
    <button class="btn bigbtn">Yeni kod</button>
    <button class="btn g bigbtn" style="color:var(--bad)">Kodu iptal et</button>
  </div>
</section>

<section class="sheet" id="phones">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Eşleşmiş telefonlar</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="grp">
      <div class="dvc"><span class="sq k"><svg class="i"><use href="#i-remote"/></svg></span><span class="tx"><b>iPhone (bu cihaz)</b><small>Şimdi bağlı</small></span><i class="st"></i></div>
      <div class="dvc"><span class="sq"><svg class="i"><use href="#i-remote"/></svg></span><span class="tx"><b>iPad</b><small>3 gün önce görüldü</small></span><button class="mini bad">İptal et</button></div>
    </div>
    <p class="note" style="margin:10px 4px 0">İptal edilen telefon yeniden eşleşmeden bağlanamaz.</p>
  </div>
</section>

<div id="hud">''')

# JS: offline reset, sleep, file seg, qr
rep("$('#sub').textContent='12 ms · Wi-Fi iyi';go(v);","$('#sub').textContent='12 ms · Wi-Fi iyi';$('#oh').textContent=\"PC'ye ulaşılamıyor\";$('#op').textContent='Salon PC kapalı olabilir ya da başka bir Wi-Fi ağındasın.';$('#ob').textContent='Tekrar dene';go(v);")
rep("  else if(o==='off'){","  else if(o==='sleep'){document.body.classList.add('off');$('#sub').textContent='Uykuda';$('#oh').textContent='Salon PC uyuyor';$('#op').textContent='Uyandırma paketi gönderebilirim, yaklaşık 10 saniye sürer.';$('#ob').textContent='Uyandır'}\n  else if(o==='off'){")
rep('</script>',"""$$('#fseg button').forEach(b=>b.addEventListener('click',()=>{$('#f-up').style.display=b.dataset.f==='up'?'':'none';$('#f-down').style.display=b.dataset.f==='down'?'':'none'}));
(()=>{let s='',x=7;const n=21,r=()=>(x=(x*1103515245+12345)&0x7fffffff)/0x7fffffff;
for(let i=0;i<n;i++)for(let j=0;j<n;j++){const f=(i<8&&j<8)||(i<8&&j>12)||(i>12&&j<8);if(!f&&r()>.52)s+=`<rect x="${j}" y="${i}" width="1" height="1"/>`}
const fd=(a,b)=>{for(let i=0;i<7;i++)for(let j=0;j<7;j++)if(i%6==0||j%6==0||(i>1&&i<5&&j>1&&j<5))s+=`<rect x="${a+j}" y="${b+i}" width="1" height="1"/>`};
fd(0,0);fd(14,0);fd(0,14);$('#qr').innerHTML=`<svg viewBox="0 0 21 21" fill="#000" shape-rendering="crispEdges">${s}</svg>`})();
</script>""")
open(p,'w',encoding='utf8').write(s)
