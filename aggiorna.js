// Comune a tutte le versioni: avvisa UNA volta all'apertura (parole neutre: può esserci qualcuno davanti)
// e poi lascia la domanda, con le novità, nel pannello segreto.
(function () {
  'use strict';
  const qui = parseInt((location.pathname.match(/\/v(\d+)\//) || [])[1], 10), card = document.querySelector('#panel .card');
  if (!qui || !card) return;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
  function vai(v) { localStorage.setItem('words_versione', v); location.replace('../index.html'); }
  function bottone(testo, chiaro, fn) {
    const b = document.createElement('button'); b.textContent = testo;
    b.style.cssText = 'flex:1;padding:10px 6px;border-radius:10px;font-size:15px;border:1px solid #2e2e2e;' + (chiaro ? 'background:#fff;color:#000;font-weight:700' : 'background:#2a2a2a;color:#fff');
    b.addEventListener('click', fn); return b;
  }
  function avviso(nuova) {
    const gia = localStorage.getItem('words_avviso') === String(nuova);
    // mai a routine cominciata: se sta già scrivendo o ha il pannello aperto, sarà per la prossima apertura
    if (gia || document.body.classList.contains('sent') || document.getElementById('prompt').innerText.trim() || !document.getElementById('panel').hidden) return;
    const velo = document.createElement('div'); velo.id = 'avviso';
    velo.style.cssText = 'position:fixed;inset:0;z-index:30;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px';
    const c = document.createElement('div'); c.style.cssText = 'background:#1b1b1b;border:1px solid #2e2e2e;border-radius:16px;padding:18px;width:100%;max-width:320px;font-size:16px;color:#ececec;text-align:center';
    const t = document.createElement('div'); t.textContent = '\u00c8 disponibile un aggiornamento.';
    const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;margin-top:16px';
    const scelto = () => localStorage.setItem('words_avviso', nuova);
    r.append(bottone('Non ora', false, () => { scelto(); velo.remove(); }), bottone('Aggiorna', true, () => { scelto(); vai(nuova); }));
    c.append(t, r); velo.append(c); document.body.append(velo);
  }
  fetch('../versioni.json', { cache: 'no-store' }).then(r => r.json()).then(d => {
    const nuova = Math.max(...d.versioni), prima = Math.max(0, ...d.versioni.filter(v => v < qui));
    if (nuova > qui) {
      const box = document.createElement('div'); box.id = 'agg';
      box.style.cssText = 'border:1px solid #3a5fc8;border-radius:12px;padding:10px;margin-bottom:10px';
      const t = document.createElement('div'); t.textContent = 'C\u2019è la versione ' + nuova + '. ' + ((d.novita || {})[nuova] || '') + ' Vuoi aggiornare?';
      const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;margin-top:8px';
      r.append(bottone('Aggiorna', true, () => vai(nuova)), bottone('Non ora', false, () => box.remove()));
      box.append(t, r); card.prepend(box);
      avviso(nuova);
    }
    if (prima) { const b = bottone('Torna alla versione ' + prima, false, () => vai(prima)); b.id = 'aggIndietro'; b.style.width = '100%'; b.style.marginTop = '8px'; card.append(b); }
  }).catch(() => {});
})();
