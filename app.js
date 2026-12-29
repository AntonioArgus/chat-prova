(function () {
  'use strict';
  const { Engine, parseCount, cleanSecret } = WordsEngine;
  const MIN_PAROLE = 8;               // sotto questa soglia il pannello avvisa
  const ROW_H = 24;
  const VERSIONE_APP = 'v24';
  const NUMERI = [500, 1000, 2000, 3000, 4000, 5000];
  const aParole = n => String(n);

  const $ = id => document.getElementById(id);
  const chat = $('chat'), thread = $('thread'), prompt_ = $('prompt'), sendBtn = $('send');
  Object.defineProperty(prompt_, 'value', {
    get() { return this.innerText.replace(/\n$/, ''); },
    set(v) { this.textContent = v; }
  });
  prompt_.addEventListener('input', () => { if (!prompt_.textContent.length) prompt_.innerHTML = ''; });
  prompt_.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); });
  const eng = new Engine(WORDS);
  // dizionario vero (660.000 parole): si carica da words.txt; finché non arriva vale quello di prova
  fetch('words.txt?v=24').then(r => r.text()).then(t => {
    const l = t.split(/\r?\n/).map(w => w.trim()).filter(w => w.length >= 3);
    if (l.length > 1000) { eng.setWords(l); if (listEl) render(false); aggiornaPannello(); }
  }).catch(() => {});

  let numParole = parseInt(localStorage.getItem('words_n') || '1000', 10);
  let timerSec = parseInt(localStorage.getItem('words_timer') || '5', 10);
  let introN = 0;                // le righe della prima schermata: tutte diverse, senza lettera pronta
  let total = 1000, front = 0, listEl = null, rows = new Map();   // rows: indice → {el, li}
  let hasScrolled = false;       // da quando ha scelto l'ultima lettera, ha ripreso a scorrere?
  let staleVisible = false;      // ci sono righe vecchie ancora in vista (da cambiare al primo movimento)
  let shownLetter = 0;           // la lettera che lo spettatore vede in questo momento
  let idleT = null, lastTop = 0, busy = false, sent = false;

  /* ---------- il finto ChatGPT ---------- */
  const box = $('box'); let singleW = 0;
  const misuratore = document.createElement('span');
  misuratore.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:17px/22px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  document.body.appendChild(misuratore);
  function autosize() {
    if (!singleW && !box.classList.contains('multi')) singleW = prompt_.clientWidth;
    chat.classList.toggle('typing', prompt_.value.length > 0);
    misuratore.textContent = prompt_.value;
    // se il testo non sta più nella riga singola, i bottoni scendono sotto (come nell'app vera)
    box.classList.toggle('multi', prompt_.value.includes('\n') || misuratore.offsetWidth > (singleW - 4));
  }
  function statoBottone() { if (busy || sent) return; const v = prompt_.value.trim().length > 0; sendBtn.className = v ? 'arrow' : 'wave'; sendBtn.innerHTML = v ? '' : '<i></i><i></i><i></i><i></i>'; }
  prompt_.addEventListener('input', () => { autosize(); statoBottone(); });
  function bubble(cls, text) { const d = document.createElement('div'); d.className = 'msg ' + cls; d.textContent = text; thread.appendChild(d); chat.scrollTop = chat.scrollHeight; return d; }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function invia() {
    const testo = prompt_.value.trim();
    if (!testo || busy || sent) return;
    busy = true; sent = true;
    total = parseCount(testo);
    chat.classList.add('started'); document.body.classList.add('sent');
    bubble('user', testo);
    prompt_.value = ''; autosize(); prompt_.blur();
    sendBtn.className = 'stop'; sendBtn.innerHTML = '';
    chat.scrollTop = 0;
    await sleep(300);
    const dot = document.createElement('div'); dot.className = 'dot'; thread.appendChild(dot);
    await sleep(1800);
    dot.remove();
    const bot = document.createElement('div'); bot.className = 'msg bot'; thread.appendChild(bot);
    const n = String(total);
    const pezzi = [['Ecco una lista di ', 0], [n + ' parole casuali', 1], [' in italiano, numerate, con oggetti, animali, luoghi, emozioni, azioni, concetti astratti e parole di uso comune. Sono mescolate tra loro.', 0]];
    for (const [t, grassetto] of pezzi) {
      for (const parola of t.split(/(?<= )/)) {
        const s = document.createElement('span'); s.className = 'f'; s.textContent = parola;
        if (grassetto) s.style.fontWeight = '700';
        bot.appendChild(s);
        await sleep(45 + Math.random() * 30);
      }
    }
    await sleep(350);
    mostraLista();
    busy = false;
  }
  sendBtn.addEventListener('click', invia);
  prompt_.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); invia(); } });

  /* ---------- la lista infinita ---------- */
  function mostraLista() {
    listEl = document.createElement('div'); listEl.id = 'list'; listEl.style.marginTop = '12px';
    front = 0; listEl.style.height = '0px';
    thread.appendChild(listEl);
    rows.clear(); hasScrolled = false; staleVisible = false; lastTop = chat.scrollTop;
    chat.scrollTop = 0; lastTop = 0;
    introN = Math.ceil((chat.clientHeight - listEl.offsetTop) / ROW_H) + 1;   // quante righe stanno nella prima schermata
    render();
    genera();
  }
  // la lista nasce a blocchi, come se ChatGPT la stesse scrivendo adesso
  let freshFrom = 1e9;
  async function genera() {
    listEl.classList.add('gen');                      // le ultime righe sfumano: si stanno ancora scrivendo
    let primo = true;
    while (front < total) {
      if (!primo) await sleep(450 + Math.random() * 250);
      if (!listEl) return;
      freshFrom = front;
      front = Math.min(total, front + (primo ? 14 : 5 + Math.floor(Math.random() * 6)));   // ≈ 12 righe al secondo
      primo = false;
      listEl.style.height = (front * ROW_H) + 'px';
      render(staleVisible);                // se la lettera è appena cambiata, le righe in vista non si toccano
      setTimeout(() => { freshFrom = 1e9; }, 700);
    }
    listEl.classList.remove('gen');
    sendBtn.className = 'wave'; sendBtn.innerHTML = '<i></i><i></i><i></i><i></i>';
    $('down').hidden = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 40;
  }
  function viewRange() {
    const top = chat.scrollTop - listEl.offsetTop;
    return { top, first: Math.max(0, Math.floor(top / ROW_H) - 12), last: Math.min(front - 1, Math.ceil((top + chat.clientHeight) / ROW_H) + 12),
             vFirst: Math.floor(top / ROW_H), vLast: Math.ceil((top + chat.clientHeight) / ROW_H) };
  }
  function setRow(rec, i, lettera) {
    if (lettera === undefined) lettera = eng.current;
    rec.li = lettera;
    rec.el.querySelector('.w').textContent = eng.wordFor(i < introN ? 99 : lettera, i);   // 99 = lista libera, mai la lettera del segreto
  }
  function render(refreshOnlyHidden) {
    if (!listEl) return;
    const v = viewRange();
    for (const [i, rec] of rows) if (i < v.first || i > v.last) { rec.el.remove(); rows.delete(i); }
    for (let i = v.first; i <= v.last; i++) {
      let rec = rows.get(i);
      if (!rec) {
        const el = document.createElement('div'); el.className = 'row-w' + (i >= freshFrom ? ' f' : ''); el.style.top = (i * ROW_H) + 'px';
        const d = String(i + 1).length;
        el.innerHTML = '<span class="n" style="width:' + (d <= 2 ? 36 : d === 3 ? 44 : 54) + 'px">' + (i + 1) + '.</span><span class="w"></span>';
        listEl.appendChild(el); rec = { el, li: -1 }; rows.set(i, rec);
        // una riga nuova che nasce in vista, mentre la lettera è appena cambiata, porta ancora la lettera che lo spettatore vede
        setRow(rec, i, (staleVisible && i >= v.vFirst - 1 && i <= v.vLast + 1) ? shownLetter : eng.current);
      } else if (rec.li !== eng.current) {
        const inView = i >= v.vFirst - 1 && i <= v.vLast + 1;
        if (!(refreshOnlyHidden && inView)) setRow(rec, i);   // le righe in vista restano com'erano finché non riprende a scorrere
      }
    }
  }

  chat.addEventListener('scroll', () => {
    if (!listEl) return;
    const moved = Math.abs(chat.scrollTop - lastTop);
    if (moved >= 2) { lastTop = chat.scrollTop; hasScrolled = true; staleVisible = false; }
    render(staleVisible);
    $('down').hidden = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 40;
    clearTimeout(idleT);
    if (timerSec > 0 && hasScrolled && eng.hasSecret() && eng.current < eng.count() - 1) idleT = setTimeout(avanza, timerSec * 1000);
  }, { passive: true });

  $('down').addEventListener('click', () => chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' }));

  /* ---------- cambio di lettera ---------- */
  function avanza() {
    clearTimeout(idleT);
    const prima = eng.current;
    if (!eng.next()) return;
    if (!staleVisible) shownLetter = prima;
    hasScrolled = false; staleVisible = true;
    render(true);                       // cambia subito tutto ciò che non si vede
    if (navigator.vibrate) navigator.vibrate(30);
    aggiornaPannello();
  }
  function indietro() { const prima = eng.current; if (eng.prev()) { if (!staleVisible) shownLetter = prima; hasScrolled = false; staleVisible = true; render(true); if (navigator.vibrate) navigator.vibrate([20, 40, 20]); aggiornaPannello(); } }

  /* ---------- gesti nascosti ---------- */
  // doppio tocco sull'icona in alto a destra = prossima lettera; in alto a sinistra = lettera precedente
  function doppioTocco(el, fn) {
    let t0 = 0;
    el.addEventListener('pointerup', () => { const n = Date.now(); if (n - t0 < 450) { t0 = 0; fn(); } else t0 = n; });
  }
  doppioTocco($('hRight'), avanza);
  // pressione lunga sul fumetto in alto a destra = ricomincia da capo, pronta per la prossima routine
  (function () {
    let t = null;
    const r_ = $('hRight');
    const start = () => { t = setTimeout(() => { t = null; if (navigator.vibrate) navigator.vibrate([15, 30, 15]); location.reload(); }, 1000); };
    const stop = () => { clearTimeout(t); t = null; };
    r_.addEventListener('pointerdown', start); r_.addEventListener('pointerup', stop); r_.addEventListener('pointerleave', stop); r_.addEventListener('pointercancel', stop);
    r_.addEventListener('contextmenu', e => e.preventDefault());
  })();
  doppioTocco($('hLeft'), indietro);
  // pressione lunga sul titolo = pannello
  (function () {
    let t = null;
    const t_ = $('hTitle');
    const start = () => { t = setTimeout(apriPannello, 650); };
    const stop = () => clearTimeout(t);
    t_.addEventListener('pointerdown', start); t_.addEventListener('pointerup', stop); t_.addEventListener('pointerleave', stop); t_.addEventListener('pointercancel', stop);
    t_.addEventListener('contextmenu', e => e.preventDefault());
  })();

  /* ---------- il pannello segreto ---------- */
  const panel = $('panel'), pWord = $('pWord'), pPos = $('pPos'), pTimer = $('pTimer');
  let posScelta = 3;
  for (let p = 1; p <= 5; p++) {
    const b = document.createElement('button'); b.textContent = p; b.dataset.p = p; pPos.appendChild(b);
    b.addEventListener('click', () => { posScelta = p; aggiornaPannello(true); });
  }
  pWord.addEventListener('input', () => aggiornaPannello(true));
  pTimer.addEventListener('change', () => { timerSec = Math.max(0, parseInt(pTimer.value || '0', 10)); localStorage.setItem('words_timer', timerSec); });
  $('pPrev').addEventListener('click', indietro);
  $('pNext').addEventListener('click', avanza);
  $('pRestart').addEventListener('click', () => { eng.restart(); hasScrolled = false; render(false); aggiornaPannello(); });
  const pNum = $('pNum');
  NUMERI.forEach(n => { const b = document.createElement('button'); b.textContent = aParole(n); b.dataset.n = n; pNum.appendChild(b);
    b.addEventListener('click', () => { numParole = n; localStorage.setItem('words_n', n); aggiornaPannello(); }); });
  $('pDone').addEventListener('click', chiudiPannello);
  $('pDone2').addEventListener('click', chiudiPannello);

  // «Incolla»: prende la parola dagli appunti del telefono (dove la scrive il pad collegato) e la mette nel campo
  $('pPaste').addEventListener('click', async () => {
    const msg = $('pPasteMsg'); msg.className = '';
    try {
      const t = await navigator.clipboard.readText();
      const parola = (t || '').trim().split(/\s+/)[0] || '';          // la prima parola, se ce ne sono di più
      const pulita = cleanSecret(parola);
      if (!pulita) { msg.className = 'err'; msg.textContent = 'Negli appunti non c\u2019è nessuna parola.'; return; }
      pWord.value = pulita.toUpperCase(); aggiornaPannello(true);
      msg.textContent = 'Incollata: ' + pulita.toUpperCase();
    } catch (e) { msg.className = 'err'; msg.textContent = 'Non riesco a leggere gli appunti: tocca «Incolla» nel fumetto che compare, oppure incolla a mano nel campo.'; }
  });

  function apriPannello() {
    const pr = getComputedStyle($('envProbe'));
    $('pVer').textContent = 'versione ' + VERSIONE_APP + ' · alto ' + pr.paddingTop + ' · basso ' + pr.paddingBottom + ' · schermo ' + innerHeight + '/' + screen.height;
    $('pPasteMsg').textContent = ''; $('pPasteMsg').className = '';
    pWord.value = eng.secret.toUpperCase(); posScelta = eng.pos; pTimer.value = timerSec;
    panel.hidden = false; aggiornaPannello(true);
    setTimeout(() => pWord.focus(), 50);
  }
  function aggiornaPannello(rileggi) {
    if (rileggi) {
      const w = cleanSecret(pWord.value);
      if (w !== eng.secret || posScelta !== eng.pos) { eng.setSecret(w, posScelta); hasScrolled = false; if (listEl) render(false); }
    }
    for (const b of pPos.children) b.classList.toggle('on', +b.dataset.p === eng.pos);
    for (const b of pNum.children) b.classList.toggle('on', +b.dataset.n === numParole);
    $('pState').textContent = eng.hasSecret() ? ('lettera ' + (eng.current + 1) + ' di ' + eng.count()) : 'nessuna parola';
    $('pPreview').innerHTML = eng.secret.split('').map((c, i) => '<span class="' + (i === eng.current ? 'cur' : '') + '">' + c.toUpperCase() + '</span>').join('') || '—';
    $('pReport').innerHTML = eng.hasSecret()
      ? 'Parole disponibili in posizione ' + eng.pos + ': ' + eng.report().map(r => '<span class="' + (r.n < MIN_PAROLE ? 'low' : '') + '">' + r.ch.toUpperCase() + ' ' + r.n + '</span>').join(' · ')
      : '';
  }
  function chiudiPannello() {
    aggiornaPannello(true);
    panel.hidden = true; pWord.blur();
    // la frase si completa da sola
    // la frase esce sempre intera, anche se Antonio non ha scritto niente
    prompt_.value = 'Creami una lista di ' + numParole + ' parole casuali in italiano';
    autosize(); statoBottone();
    prompt_.focus({ preventScroll: true });
    cursoreInFondo(); setTimeout(cursoreInFondo, 60);
  }
  function cursoreInFondo() {
    const r = document.createRange(); r.selectNodeContents(prompt_); r.collapse(false);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /* ---------- tastiera subito, come l'app vera ---------- */
  // Safari permette di aprire la tastiera solo dopo un tocco: ci proviamo all'apertura e, se non parte, al primo tocco.
  function aprimiTastiera() { if (panel.hidden) prompt_.focus({ preventScroll: true }); }
  aprimiTastiera();
  document.addEventListener('pointerup', e => { if (document.activeElement !== prompt_ && panel.hidden && !busy && !listEl && !sent) aprimiTastiera(); }, { passive: true });
  addEventListener('pageshow', aprimiTastiera);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) aprimiTastiera(); });
  // con la tastiera aperta la pagina si accorcia: la barra resta sopra la tastiera
  function adattaAltezza() {
    const vv = window.visualViewport; if (!vv) return;
    const tastiera = vv.height < screen.height - 150;
    // senza tastiera la pagina arriva ai bordi veri (bottom:0); con la tastiera si accorcia fino alla tastiera
    document.body.style.bottom = tastiera ? 'auto' : '0';
    document.body.style.height = tastiera ? vv.height + 'px' : 'auto';
    document.body.classList.toggle('nokb', !tastiera);
    window.scrollTo(0, 0);
  }
  prompt_.addEventListener('blur', () => { [100, 400, 900, 1600].forEach(ms => setTimeout(adattaAltezza, ms)); });
  if (window.visualViewport) { visualViewport.addEventListener('resize', adattaAltezza); visualViewport.addEventListener('scroll', adattaAltezza); adattaAltezza(); }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
