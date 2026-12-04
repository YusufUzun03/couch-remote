// Same language switch as index.html: Turkish is the source text, English sits in data-en.
(() => {
  const els = [...document.querySelectorAll('[data-en]')];
  for (const el of els) el.dataset.tr = el.innerHTML;
  const titles = { tr: document.title, en: document.documentElement.dataset.titleEn || document.title };
  function apply(lang) {
    for (const el of els) el.innerHTML = lang === 'en' ? el.dataset.en : el.dataset.tr;
    document.documentElement.lang = lang;
    document.title = titles[lang];
    document.getElementById('langTr').classList.toggle('on', lang === 'tr');
    document.getElementById('langEn').classList.toggle('on', lang === 'en');
    try { localStorage.setItem('lang', lang); } catch {}
  }
  let pref = null;
  try { pref = localStorage.getItem('lang'); } catch {}
  const auto = (navigator.language || 'tr').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  document.getElementById('langTr').onclick = () => apply('tr');
  document.getElementById('langEn').onclick = () => apply('en');
  apply(pref === 'tr' || pref === 'en' ? pref : auto);
})();
