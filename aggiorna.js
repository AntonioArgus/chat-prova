// Comune a tutte le versioni: avvisa UNA volta all'apertura (parole neutre: può esserci qualcuno davanti)
// e poi lascia la domanda, con le novità, nel pannello segreto.
(function () {
  'use strict';
  const qui = parseInt((location.pathname.match(/\/v(\d+)\//) || [])[1], 10), card = document.querySelector('#panel .card');
  if (!qui || !card) return;
  const posto = document.getElementById('versioni') || card;      // dalla 26 le versioni stanno nelle impostazioni
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
  function aggiorna(v) { localStorage.setItem('words_prima', qui); vai(v); }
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
    const scelto = () => localStorage.setItem('words_avviso', nuova);
    finestra('avviso', '\u00c8 disponibile un aggiornamento.', 'Non ora', scelto, 'Aggiorna', () => { scelto(); aggiorna(nuova); });
  }
  function finestra(id, testo, no, seNo, si, seSi) {
    const velo = document.createElement('div'); velo.id = id;
    velo.style.cssText = 'position:fixed;inset:0;z-index:30;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:24px';
    const c = document.createElement('div'); c.style.cssText = 'background:#1b1b1b;border:1px solid #2e2e2e;border-radius:16px;padding:18px;width:100%;max-width:320px;font-size:16px;color:#ececec;text-align:center';
    const t = document.createElement('div'); t.textContent = testo;
    const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;margin-top:16px';
    r.append(bottone(no, false, () => { seNo(); velo.remove(); }), bottone(si, true, seSi));
    c.append(t, r); velo.append(c); document.body.append(velo);
  }
  // Tornare indietro: dito tenuto più di 3 secondi (il tasto si riempie) E conferma in mezzo allo schermo
  function tornaIndietro(prima) {
    const b = bottone('Tieni premuto per tornare alla ' + prima, false, () => {}); b.id = 'aggIndietro';
    b.style.cssText += ';width:100%;margin-top:22px;background:linear-gradient(#7a3b2e,#7a3b2e) no-repeat 0 0/0% 100% #2a2a2a;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none';
    let t = null;
    const lascia = () => { clearTimeout(t); b.style.transition = 'none'; b.style.backgroundSize = '0% 100%'; };
    b.addEventListener('pointerdown', () => {
      b.style.transition = 'background-size 3.2s linear'; b.style.backgroundSize = '100% 100%';
      clearTimeout(t); t = setTimeout(() => { lascia(); finestra('confermaIndietro', 'Vuoi davvero tornare alla versione ' + prima + '?', 'No, resto qui', () => {}, 'S\u00ec, torna', () => vai(prima)); }, 3200);
    });
    for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, lascia);
    b.addEventListener('contextmenu', e => e.preventDefault());
    return b;
  }
  fetch('../versioni.json', { cache: 'no-store' }).then(r => r.json()).then(d => {
    const nuova = Math.max(...d.versioni), venivo = parseInt(localStorage.getItem('words_prima'), 10),
      // si torna a quella che si usava prima dell'aggiornamento; se non si sa, a quella subito sotto
      prima = venivo < qui && d.versioni.includes(venivo) ? venivo : Math.max(0, ...d.versioni.filter(v => v < qui));
    if (nuova > qui) {
      const box = document.createElement('div'); box.id = 'agg';
      box.style.cssText = 'border:1px solid #3a5fc8;border-radius:12px;padding:10px;margin-bottom:10px';
      const t = document.createElement('div'); t.textContent = 'C\u2019è la versione ' + nuova + '. ' + ((d.novita || {})[nuova] || '') + ' Vuoi aggiornare?';
      const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;margin-top:8px';
      r.append(bottone('Aggiorna', true, () => aggiorna(nuova)), bottone('Non ora', false, () => { box.remove(); document.body.classList.remove('agg'); }));
      box.append(t, r); posto.prepend(box); document.body.classList.add('agg');
      avviso(nuova);
    }
    if (prima) { posto.append(tornaIndietro(prima)); }
  }).catch(() => {});
})();
