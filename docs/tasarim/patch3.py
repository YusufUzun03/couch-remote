import re
s=open('ui-v2.src.html',encoding='utf8').read()

# --- CSS ---
s=s.replace('--acc-soft:rgba(10,132,255,.16);','--acc-soft:color-mix(in srgb,var(--acc) 16%,transparent);',1)
s=s.replace('--acc-soft:rgba(0,122,255,.12);','--acc-soft:color-mix(in srgb,var(--acc) 12%,transparent);',1)
css=r'''
.sheet .hd{display:grid;grid-template-columns:1fr auto 1fr}
.sheet .hd>:last-child{justify-self:end}
.sheet .hd .bk{display:flex;align-items:center;gap:2px;justify-self:start;visibility:hidden;font-size:16px}
.sheet.sub .hd .bk{visibility:visible}
.pg{display:none}.pg.on{display:block;animation:in .22s var(--ease)}
.grp>div.rowsl{flex-direction:column;align-items:stretch;justify-content:center;padding:12px 14px;gap:10px;height:auto}
.rowsl .lh{display:flex;align-items:center;justify-content:space-between}
.slider.m{height:32px;border-radius:10px;flex:none}.slider.m i{border-radius:10px 0 0 10px}
[data-drag]{touch-action:none;cursor:pointer}
.seg.in{margin:0;width:100%}
.note{font-size:13px;color:var(--tx2);margin:-10px 8px 18px;line-height:1.35}
.prev{height:120px;border-radius:16px;background:var(--pad);border:.5px solid var(--line);position:relative;overflow:hidden;margin-bottom:18px;background-image:radial-gradient(circle,var(--dot) 1.1px,transparent 1.4px);background-size:20px 20px}
.prev b{position:absolute;left:14px;top:14px;height:26px;padding:0 12px;border-radius:13px;background:var(--acc);color:#fff;font-size:12px;display:flex;align-items:center}
.prev i{position:absolute;left:14px;bottom:14px;width:96px;height:6px;border-radius:3px;background:var(--acc)}
.prev u{position:absolute;right:16px;bottom:14px;width:44px;height:44px;border-radius:50%;background:var(--acc-soft);border:1.5px solid var(--acc)}
#hud{position:fixed;top:calc(var(--top) + 12px);left:50%;transform:translate(-50%,-90px);z-index:50;display:flex;align-items:center;gap:10px;height:44px;padding:0 16px;border-radius:22px;background:var(--sheet);border:.5px solid var(--line);box-shadow:var(--shadow);transition:transform .4s var(--spring);font-weight:700;pointer-events:none}
#hud.on{transform:translate(-50%,0)}#hud .bar{width:96px}#hud b{width:26px;text-align:right}
.dvc{display:flex;align-items:center;gap:12px;min-height:64px!important}
.dvc .bd{width:40px;height:40px;border-radius:11px;background:var(--s3);display:grid;place-items:center;flex:none}
.dvc .tx{flex:1;min-width:0}.dvc b{display:block;font-weight:600;font-size:16px}.dvc small{font-size:13px;color:var(--tx2)}
.dvc .st{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none}.dvc.offl .st{background:var(--tx3)}.dvc.offl{opacity:.65}
.ta{min-height:96px;border-radius:14px;background:var(--s3);padding:12px 14px;font-size:16px;color:var(--tx3)}
.ta.big{min-height:120px}
.drop{border:1.5px dashed var(--s4);border-radius:var(--r);padding:26px 16px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;color:var(--tx2);font-size:14px;margin-bottom:18px}
.drop .bd{width:48px;height:48px;border-radius:14px;background:var(--acc-soft);color:var(--acc);display:grid;place-items:center}
.prog{height:4px;border-radius:2px;background:var(--s3);margin-top:6px;overflow:hidden}.prog i{display:block;height:100%;width:62%;background:var(--acc);border-radius:2px}
.gn{width:30px;height:30px;border-radius:50%;background:var(--acc-soft);color:var(--acc);display:grid;place-items:center;font-weight:700;font-size:14px;flex:none}
#lock{position:fixed;inset:0;z-index:45;background:#000;color:#fff;display:none;flex-direction:column;align-items:center;max-width:480px;margin:0 auto;padding:calc(var(--top) + 70px) 20px calc(var(--bot) + 30px)}
#lock.on{display:flex}
#lock .tm2{font:600 84px/1 -apple-system,"SF Pro Display",system-ui,sans-serif;letter-spacing:-.04em}
#lock .dt{font-size:20px;color:rgba(235,235,245,.6);margin-top:6px}
#lock .wg{margin-top:auto;width:100%;background:#1c1c1e;border-radius:22px;padding:14px;display:flex;align-items:center;gap:12px}
#lock .wg .art{width:52px;height:52px;border-radius:10px}
#lock .wg b{display:block;font-size:16px}#lock .wg small{color:rgba(235,235,245,.6);font-size:13px}
#lock .wg .ctl{margin-left:auto;display:flex;gap:2px}#lock .wg .ctl .i{width:26px;height:26px}
.rec .dot{background:var(--warn);box-shadow:0 0 0 3px rgba(255,159,10,.2);animation:pulse 1s ease-in-out infinite}
.pad{touch-action:none}
@media(min-width:700px){#app{max-width:640px}}
@media(orientation:landscape) and (max-height:520px){
 #app{max-width:none;display:grid;grid-template-columns:84px 1fr;grid-template-rows:auto 1fr auto;border:0}
 #tabs{grid-column:1;grid-row:1/4;flex-direction:column;justify-content:center;gap:6px;border-top:0;border-right:.5px solid var(--line);padding:var(--top) 6px 8px}
 #tabs button{flex:none;padding:10px 0}
 #top{grid-column:2;grid-row:1;padding-top:8px}#views{grid-column:2;grid-row:2}#kbd{grid-column:2;grid-row:3}
 .sheet{max-width:560px}.padwrap{margin-top:0}.dock{padding:8px 16px}.clickbar{height:52px}
}
</style>'''
s=s.replace('</style>',css,1)

# --- HTML: chip opens device; mixer hd span ---
s=s.replace('<button class="chip" aria-label="Cihaz seç">','<button class="chip" data-open="device" aria-label="Cihaz seç">',1)
s=s.replace('<div class="hd"><b>Uygulama sesleri</b>','<div class="hd"><span></span><b>Uygulama sesleri</b>',1)
s=s.replace('<div class="slider"><i style="width:46%"></i></div><output>46</output>','<div class="slider" data-drag data-out="#vout" data-hud><i style="width:46%"></i></div><output id="vout">46</output>',1)
s=s.replace('<div class="bar"><i style="width:38%"></i><u style="left:38%"></u></div>','<div class="bar" data-drag style="padding:10px 0;background:none;height:25px;margin-top:-10px;background-clip:content-box"><i style="width:38%;top:10px;bottom:10px;position:absolute"></i><u style="left:38%"></u></div>',1)

# keyboard: wrap keys, add type panel, seg ids
s=s.replace('<div class="seg"><button class="on">Tuşlar</button><button>Yazı</button></div>\n    <div class="strip">','<div class="seg" id="kseg"><button class="on" data-k="keys">Tuşlar</button><button data-k="type">Yazı</button></div>\n    <div id="k-keys"><div class="strip">',1)
s=s.replace('<button class="ent"><svg class="i s"><use href="#i-return"/></svg></button></div>\n    </div>\n  </section>','<button class="ent"><svg class="i s"><use href="#i-return"/></svg></button></div>\n    </div></div>\n    <div id="k-type" style="display:none;padding:0 16px"><div class="ta">Yazdığın metin PC\'deki imlece gider…</div><div class="strip" style="padding:10px 0 4px"><button>Son: toplantı notları</button><button>Son: https://couch…</button></div><div style="display:flex;gap:8px;margin-top:6px"><button class="btn g" style="flex:1;height:44px;border-radius:22px">Temizle</button><button class="btn" style="flex:2;height:44px;border-radius:22px">Gönder</button></div></div>\n  </section>',1)

# aktar tiles open sheets
s=s.replace('<button class="tile"><span class="bd"><svg class="i"><use href="#i-clipboard"/>','<button class="tile" data-open="clip"><span class="bd"><svg class="i"><use href="#i-clipboard"/>',1)
s=s.replace('<button class="tile"><span class="bd"><svg class="i"><use href="#i-upload"/>','<button class="tile" data-open="file"><span class="bd"><svg class="i"><use href="#i-upload"/>',1)
# touchpad dock: gestures
s=s.replace('<button><svg class="i s"><use href="#i-search"/></svg>Jestler</button>','<button data-open="gest"><svg class="i s"><use href="#i-search"/></svg>Jestler</button>',1)
# power menu: scenes
s=s.replace('<button><svg class="i s"><use href="#i-tv"/></svg>Sahneler','<button data-open="scenes"><svg class="i s"><use href="#i-tv"/></svg>Sahneler',1)

# --- replace settings .. onb ---
a=s.index('<section class="sheet" id="settings"'); b=s.index('<section id="onb">')
CH='<svg class="i xs cv"><use href="#i-chevron"/></svg>'
def sw(on=False): return '<span class="sw%s"></span>'%(' on' if on else '')
def sl(lab,val,pct): return '<div class="rowsl"><div class="lh"><span class="t">%s</span><small id="o-%s">%s</small></div><div class="slider m" data-drag data-out="#o-%s"><i style="width:%d%%"></i></div></div>'%(lab,lab[:3],val,lab[:3],pct)
new='''<section class="sheet" id="settings" style="height:90%">
  <div class="gr"></div>
  <div class="hd"><button class="bk" id="sback"><svg class="i xs" style="transform:rotate(180deg)"><use href="#i-chevron"/></svg>Ayarlar</button><b id="stt">Ayarlar</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="pg on" data-pg="main">
      <div class="grp">
        <div data-go="touch"><span class="sq"><svg class="i"><use href="#i-touchpad"/></svg></span><span class="t">Touchpad</span>CHEV</div>
        <div data-go="kbd"><span class="sq g"><svg class="i"><use href="#i-keyboard"/></svg></span><span class="t">Klavye</span><small>Türkçe Q</small>CHEV</div>
        <div data-go="look"><span class="sq p"><svg class="i"><use href="#i-moon"/></svg></span><span class="t">Görünüm</span><small>Koyu</small>CHEV</div>
        <div data-go="beh"><span class="sq o"><svg class="i"><use href="#i-gauge"/></svg></span><span class="t">Davranış</span>CHEV</div>
      </div>
      <div class="grp">
        <div data-open="device"><span class="sq k"><svg class="i"><use href="#i-desktop"/></svg></span><span class="t">Cihazlar ve TV</span><small>3 cihaz</small>CHEV</div>
        <div><span class="sq g"><svg class="i"><use href="#i-remote"/></svg></span><span class="t">Siri ve Kestirmeler</span>CHEV</div>
      </div>
      <div class="grp">
        <div><span class="sq g"><svg class="i"><use href="#i-wifi-off"/></svg></span><span class="t">Bağlantı sorun giderici</span>CHEV</div>
        <div><span class="t">Hakkında</span><small>0.12.1</small>CHEV</div>
      </div>
    </div>
    <div class="pg" data-pg="touch" data-title="Touchpad">
      <div class="cap" style="margin-top:0">Hareket</div>
      <div class="grp">SL1SL2</div>
      <div class="cap">Dokunma</div>
      <div class="grp"><div><span class="t">Dokunarak tıkla</span>SW1</div><div><span class="t">Doğal kaydırma</span>SW2</div><div><span class="t">Üç parmakla sürükle</span>SW3</div></div>
      <p class="note">Doğal kaydırma açıkken parmağın yukarı giderse sayfa yukarı kayar.</p>
    </div>
    <div class="pg" data-pg="kbd" data-title="Klavye">
      <div class="grp"><div><span class="t">Düzen</span><small>Türkçe Q</small>CHEV</div><div><span class="t">Otomatik büyük harf</span>SW4</div><div><span class="t">Tuş sesi</span>SW5</div></div>
      <div class="cap">Kısayol şeridi</div>
      <div class="grp"><div><span class="t">Kopyala · Yapıştır · Geri al</span><small>sabit</small></div><div><span class="t">Alt + Tab · Esc · Win</span><small>sabit</small></div></div>
    </div>
    <div class="pg" data-pg="look" data-title="Görünüm">
      <div class="prev"><b>Salon PC</b><i></i><u></u></div>
      <div class="cap" style="margin-top:0">Tema</div>
      <div class="seg g" id="tseg" style="margin:0 0 18px"><button class="on" data-t="dark">Koyu</button><button data-t="light">Açık</button><button data-t="dark">Otomatik</button></div>
      <div class="cap" style="margin-top:0">Vurgu rengi</div>
      <div class="grp"><div class="acs" id="acs"><i style="background:#0a84ff" class="on"></i><i style="background:#30d158"></i><i style="background:#ff9f0a"></i><i style="background:#ff453a"></i><i style="background:#bf5af2"></i><i style="background:#64d2ff"></i></div></div>
      <div class="grp"><div><span class="t">Dil</span><small>Türkçe</small>CHEV</div></div>
    </div>
    <div class="pg" data-pg="beh" data-title="Davranış">
      <div class="cap" style="margin-top:0">Dokunma geri bildirimi</div>
      <div class="seg g" style="margin:0 0 18px"><button>Kapalı</button><button class="on">Hafif</button><button>Güçlü</button></div>
      <div class="grp"><div><span class="t">Cihaza göre ekranı aç</span>SW6</div><div><span class="t">Ekran açık kalsın</span><small>10 dk</small>CHEV</div></div>
      <p class="note">TV seçiliyse Kumanda, PC seçiliyse Touchpad ile açılır.</p>
    </div>
  </div>
</section>

<section class="sheet" id="device">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Cihaz seç</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="cap" style="margin-top:0">Bilgisayarlar</div>
    <div class="grp">
      <div class="dvc"><span class="bd"><svg class="i"><use href="#i-desktop"/></svg></span><span class="tx"><b>Salon PC</b><small>Bağlı · 12 ms</small></span><svg class="i s" style="color:var(--acc)"><use href="#i-check"/></svg></div>
      <div class="dvc offl"><span class="bd"><svg class="i"><use href="#i-desktop"/></svg></span><span class="tx"><b>Yatak odası PC</b><small>Kapalı</small></span><i class="st"></i></div>
    </div>
    <div class="cap">Televizyonlar</div>
    <div class="grp"><div class="dvc"><span class="bd"><svg class="i"><use href="#i-tv"/></svg></span><span class="tx"><b>Oturma odası TV</b><small>LG webOS · bağlı</small></span><i class="st"></i></div></div>
    <div class="grp"><div style="color:var(--acc)"><span class="sq" style="background:var(--acc-soft);color:var(--acc)"><svg class="i"><use href="#i-add"/></svg></span><span class="t">Cihaz ekle</span></div></div>
  </div>
</section>

<section class="sheet" id="clip">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Pano</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="cap" style="margin-top:0">PC panosu</div>
    <div class="card"><div class="clip"><p>https://couch-remote.lokma.workers.dev</p><button class="btn">Al</button></div></div>
    <div class="cap">Telefondan gönder</div>
    <div class="ta">Metni yaz ya da yapıştır…</div>
    <button class="btn" style="width:100%;height:46px;border-radius:23px;margin:10px 0 18px;font-size:16px">PC panosuna gönder</button>
    <div class="cap" style="margin-top:0">Geçmiş</div>
    <div class="list"><div><span class="tx"><b>toplantı notları taslağı</b><small>2 dk önce</small></span><svg class="i s cv"><use href="#i-clipboard"/></svg></div><div><span class="tx"><b>192.168.1.24</b><small>dün</small></span><svg class="i s cv"><use href="#i-clipboard"/></svg></div></div>
  </div>
</section>

<section class="sheet" id="file">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Dosya gönder</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="drop"><span class="bd"><svg class="i l"><use href="#i-upload"/></svg></span><b style="color:var(--tx);font-size:16px">Dosya seç</b>Foto, video ya da belge. PC'de İndirilenler'e kaydolur.</div>
    <div class="cap" style="margin-top:0">Gönderiliyor</div>
    <div class="list"><div><span class="fic"><svg class="i s"><use href="#i-photo"/></svg></span><span class="tx"><b>IMG_4022.mov</b><small>38 / 61 MB</small><div class="prog"><i></i></div></span></div></div>
    <div class="cap">Bitenler</div>
    <div class="list"><div><span class="fic"><svg class="i s"><use href="#i-photo"/></svg></span><span class="tx"><b>IMG_4021.jpg</b><small>2,4 MB · bugün 21:08</small></span><svg class="i xs" style="color:var(--ok)"><use href="#i-check"/></svg></div></div>
  </div>
</section>

<section class="sheet" id="scenes">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Sahneler</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="grp">
      <div class="dvc"><span class="sq o"><svg class="i"><use href="#i-play"/></svg></span><span class="tx"><b>Film modu</b><small>Ekranı kapat · ses 40 · Netflix</small></span>CHEV</div>
      <div class="dvc"><span class="sq k"><svg class="i"><use href="#i-vol-up"/></svg></span><span class="tx"><b>Müzik</b><small>Spotify · ses 55</small></span>CHEV</div>
      <div class="dvc"><span class="sq p"><svg class="i"><use href="#i-sleep"/></svg></span><span class="tx"><b>Uyku</b><small>Ekranı kapat · 30 dk sonra uyut</small></span>CHEV</div>
    </div>
    <div class="grp"><div style="color:var(--acc)"><span class="sq" style="background:var(--acc-soft);color:var(--acc)"><svg class="i"><use href="#i-add"/></svg></span><span class="t">Yeni sahne</span></div></div>
  </div>
</section>

<section class="sheet" id="gest">
  <div class="gr"></div>
  <div class="hd"><span></span><b>Jestler</b><button data-close>Bitti</button></div>
  <div class="body">
    <div class="grp">
      <div><span class="gn">1</span><span class="t">Sürükle</span><small>İmleci taşı</small></div>
      <div><span class="gn">1</span><span class="t">Dokun</span><small>Sol tık</small></div>
      <div><span class="gn">2</span><span class="t">Dokun</span><small>Sağ tık</small></div>
      <div><span class="gn">2</span><span class="t">Sürükle</span><small>Kaydır</small></div>
      <div><span class="gn">3</span><span class="t">Yukarı</span><small>Görev görünümü</small></div>
      <div><span class="gn">3</span><span class="t">Yana</span><small>Masaüstü değiştir</small></div>
    </div>
  </div>
</section>

<div id="hud"><svg class="i s"><use href="#i-vol-up"/></svg><div class="bar"><i style="width:46%"></i></div><b>46</b></div>

<section id="lock">
  <div class="tm2">21:08</div><div class="dt">Cuma, 4 Aralık</div>
  <div class="wg"><div class="art"><svg class="i l"><use href="#i-play"/></svg></div><span><b>Dune: Part Two</b><small>Salon PC · Netflix</small></span><span class="ctl"><svg class="i"><use href="#i-pause"/></svg><svg class="i"><use href="#i-next"/></svg></span></div>
</section>

'''
new=new.replace('CHEV',CH)
new=new.replace('SL1',sl('Hız','6',60)).replace('SL2',sl('Kaydırma','4',40))
for i,on in [(1,1),(2,1),(3,0),(4,1),(5,0),(6,1)]: new=new.replace('SW%d'%i,sw(on))
s=s[:a]+new+s[b:]
s=s.replace("o-Kay","o-Kay")  # id from lab[:3]

# --- JS ---
js=r'''
function hud(v){const h=$('#hud');h.querySelector('b').textContent=v;h.querySelector('.bar i').style.width=v+'%';h.classList.add('on');clearTimeout(hud.t);hud.t=setTimeout(()=>h.classList.remove('on'),1400)}
$$('[data-drag]').forEach(el=>{const set=e=>{const r=el.getBoundingClientRect(),p=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));el.querySelector('i').style.width=p*100+'%';const u=el.querySelector('u');if(u)u.style.left=p*100+'%';const v=Math.round(p*100);if(el.dataset.out)$(el.dataset.out).textContent=v;if('hud' in el.dataset)hud(v)};el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);set(e);el.onpointermove=set});el.addEventListener('pointerup',()=>el.onpointermove=null)});
$$('.sw').forEach(x=>x.parentElement.onclick=()=>x.classList.toggle('on'));
$$('.seg.g').forEach(g=>g.querySelectorAll('button').forEach(b=>b.onclick=()=>{g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));if(b.dataset.t)theme(b.dataset.t)}));
$$('#acs i').forEach(i=>i.onclick=()=>{$$('#acs i').forEach(x=>x.classList.toggle('on',x===i));document.documentElement.style.setProperty('--acc',i.style.background)});
$$('#kseg button').forEach(b=>b.onclick=()=>{$$('#kseg button').forEach(x=>x.classList.toggle('on',x===b));$('#k-keys').style.display=b.dataset.k==='keys'?'':'none';$('#k-type').style.display=b.dataset.k==='type'?'':'none'});
function pg(n){const st=$('#settings');$$('#settings .pg').forEach(p=>p.classList.toggle('on',p.dataset.pg===n));st.classList.toggle('sub',n!=='main');const p=$('#settings .pg.on');$('#stt').textContent=p.dataset.title||'Ayarlar'}
$$('[data-go]').forEach(r=>r.onclick=()=>pg(r.dataset.go));$('#sback').onclick=()=>pg('main');
$('#v-remote .play').onclick=e=>{const u=e.currentTarget.querySelector('use'),p=u.getAttribute('href')==='#i-pause';u.setAttribute('href',p?'#i-play':'#i-pause')};
$('#lock').onclick=e=>e.currentTarget.classList.remove('on');
$$('.sheet').forEach(sh=>{let y0=null;sh.querySelectorAll('.gr,.hd').forEach(h=>{h.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;y0=e.clientY;h.setPointerCapture(e.pointerId);sh.style.transition='none'});h.addEventListener('pointermove',e=>{if(y0!=null)sh.style.transform='translateY('+Math.max(0,e.clientY-y0)+'px)'});h.addEventListener('pointerup',e=>{if(y0==null)return;const d=e.clientY-y0;y0=null;sh.style.transition='';sh.style.transform='';if(d>90)closeAll()})})});
'''
s=s.replace("window.show=(v,o)=>{closeAll();document.body.classList.remove('kbd-on','off');","window.show=(v,o)=>{closeAll();pg('main');$('#lock').classList.remove('on');document.body.classList.remove('kbd-on','off','rec');")
s=s.replace("else if(o==='kbd')document.body.classList.add('kbd-on');","else if(o==='kbd')document.body.classList.add('kbd-on');\n  else if(o==='type'){document.body.classList.add('kbd-on');$('#kseg [data-k=type]').click()}\n  else if(o==='rec'){document.body.classList.add('rec');$('#sub').textContent='Yeniden bağlanıyor…'}\n  else if(o==='lock')$('#lock').classList.add('on')\n  else if(o&&o.startsWith('set:')){open('settings');pg(o.slice(4))}")
s=s.replace("window.theme=t=>","%s\nwindow.theme=t=>"%js,1)
open('ui-v2.src.html','w',encoding='utf8').write(s)
