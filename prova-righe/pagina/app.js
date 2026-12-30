(function () {
  'use strict';
  // prova isolata: non legge e non tocca le impostazioni della versione vera
  const localStorage = { d: {}, getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, v) { this.d[k] = String(v); } };
  const { Engine, parseCount, cleanSecret, primaParola, lumenId, smithChiave, smithTesti, injectId, injectTesto, puntini } = WordsEngine;
  const MIN_PAROLE = 8;               // sotto questa soglia il pannello avvisa
  const ROW_H = 24;
  const VERSIONE_APP = 'v34';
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
  fetch('../../words.txt').then(r => r.text()).then(t => {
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
  let partita = false;           // la lista è già stata fatta scorrere almeno una volta?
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
    if (fintaOn && tasti.length && !sent) prompt_.value = frase();      // finta scrittura: la frase parte sempre intera
    const testo = prompt_.value.trim();
    if (!testo || busy || sent) return;
    busy = true; sent = true;
    if (padVista) localStorage.setItem('words_lumen_usata', padVista);      // quel che c'è adesso sul pad è di questa routine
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
    rows.clear(); hasScrolled = false; staleVisible = false; partita = false; lastTop = chat.scrollTop;
    chat.scrollTop = 0; lastTop = 0;
    introN = Math.ceil((chat.clientHeight - listEl.offsetTop) / ROW_H) + 1;   // quante righe stanno nella prima schermata
    render();
    segnaPuntini();
    contoAllaRovescia();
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

  // il «vai»: da quando compare la lista, la riga sotto del tasto in alto a sinistra si accorcia di un passo al secondo.
  // Quando si ferma (5 secondi) si può partire. Senza parola non si muove. Arriva sempre in fondo: alla fine è l'icona vera.
  const PASSI = 5, LUNGA = 16, CORTA = 9;
  let passo = 0, passoT = null;
  function contoAllaRovescia() {
    clearInterval(passoT); passo = 0;
    passoT = setInterval(() => {
      if (!eng.hasSecret()) return;
      passo++;
      document.querySelector('.giu').style.strokeDasharray = (LUNGA - (LUNGA - CORTA) * passo / PASSI) + ' 40';
      if (passo >= PASSI) clearInterval(passoT);
    }, 1000);
  }
  // appena la lista si muove, anche le righe libere della prima schermata prendono la prima lettera
  function finePrimaSchermata() {
    if (!introN || !eng.hasSecret()) return;
    introN = 0;
    for (const rec of rows.values()) rec.li = -1;      // da riscrivere tutte al prossimo disegno
  }
  chat.addEventListener('scroll', () => {
    if (!listEl) return;
    const moved = Math.abs(chat.scrollTop - lastTop);
    if (moved >= 2) { lastTop = chat.scrollTop; hasScrolled = true; staleVisible = false; partita = true; finePrimaSchermata(); segnaPuntini(); }
    render(staleVisible);
    $('down').hidden = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 40;
    clearTimeout(idleT);
    if (timerSec > 0 && hasScrolled && eng.hasSecret() && eng.current < eng.count() - 1) idleT = setTimeout(avanza, timerSec * 1000);
  }, { passive: true });

  $('down').addEventListener('click', () => chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' }));

  /* ---------- cambio di lettera ---------- */
  // i tre puntini in alto a destra: si ingrossano uno alla volta sulle ultime tre lettere.
  // Seguono la lettera che lo spettatore HA DAVANTI: finito il timer non cambia niente, il puntino scatta quando la lista riprende a scorrere.
  function segnaPuntini() {
    const n = listEl && partita ? puntini(eng.count(), staleVisible ? shownLetter : eng.current) : 0;
    document.querySelectorAll('.i-dots circle').forEach((c, i) => c.classList.toggle('on', i < n));
  }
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
  let posScelta = Math.min(5, Math.max(1, parseInt(localStorage.getItem('words_pos') || '3', 10) || 3));
  eng.pos = posScelta;           // la posizione si ricorda, come il resto
  for (let p = 1; p <= 5; p++) {
    const b = document.createElement('button'); b.textContent = p; b.dataset.p = p; pPos.appendChild(b);
    b.addEventListener('click', () => { posScelta = p; localStorage.setItem('words_pos', p); aggiornaPannello(true); });
  }
  pWord.addEventListener('input', () => aggiornaPannello(true));
  pTimer.addEventListener('change', () => { timerSec = Math.max(0, parseInt(pTimer.value || '0', 10)); localStorage.setItem('words_timer', timerSec); riepilogo(); });
  $('pPrev').addEventListener('click', indietro);
  $('pNext').addEventListener('click', avanza);
  $('pRestart').addEventListener('click', () => { eng.restart(); hasScrolled = false; staleVisible = false; render(false); aggiornaPannello(); });
  const pNum = $('pNum');
  NUMERI.forEach(n => { const b = document.createElement('button'); b.textContent = aParole(n); b.dataset.n = n; pNum.appendChild(b);
    b.addEventListener('click', () => { numParole = n; localStorage.setItem('words_n', n); aggiornaPannello(); }); });
  $('pDone').addEventListener('click', chiudiPannello);
  $('pBack').addEventListener('click', tornaAllaChat);

  // «Incolla»: prende la parola dagli appunti del telefono (dove la scrive il pad collegato) e la mette nel campo
  // «Incolla la parola arrivata»: un tasto solo, da qualunque parte arrivi.
  // Con Lumen o MysterSmith: la parola fresca del pad; se non c'è, gli appunti; se neanche lì, l'ultima rimasta sul pad.
  // (la parola del pad è già in memoria: gli appunti vanno letti subito dopo il tocco, o l'iPhone li nega)
  async function incolla() {
    const msg = $('pPasteMsg'), pad = padUltima && padUltima.parola ? padUltima : null;
    const dalPad = () => { fintaFerma = true; caricaDalPad(pad); messaggio(msg, 'Da ' + PAD[fonte].nome + ': ' + pad.parola.toUpperCase()); };
    if (panel.hidden && sent) return;
    if (pad && padBuona(pad)) return dalPad();
    let testo = null;
    try { testo = primaParola(await navigator.clipboard.readText()); } catch (e) { /* appunti negati */ }
    if (testo) {
      if (!panel.hidden) { pWord.value = testo.toUpperCase(); aggiornaPannello(true); }
      else { if (sent) return; eng.setSecret(testo, eng.pos); fintaFerma = true; hasScrolled = false; }
      segnale();
      return messaggio(msg, 'Dagli appunti: ' + testo.toUpperCase());
    }
    if (pad) return dalPad();
    messaggio(msg, testo === null ? 'Non riesco a leggere gli appunti: se compare «Incolla» toccalo, oppure scrivi la parola qui sotto.' : 'Non è arrivata nessuna parola: scrivila qui sotto.', true);
  }
  $('pPaste').addEventListener('click', incolla);

  /* ---------- il microfono: pieno = la parola c'è · dito tenuto = la leggo · doppio tocco = incolla la parola arrivata ---------- */
  function segnale() { document.body.classList.toggle('arrivata', eng.hasSecret()); }
  (function () {
    const mic = $('mic'), spia = $('spia'); let t = null, tenuto = false, ultimo = 0;
    const via = () => { clearTimeout(t); spia.hidden = true; };
    mic.addEventListener('pointerdown', () => { tenuto = false; clearTimeout(t); t = setTimeout(() => { tenuto = true; spia.textContent = eng.secret || '\u2013'; spia.hidden = false; }, 300); });
    for (const e of ['pointerup', 'pointercancel', 'pointerleave']) mic.addEventListener(e, via);
    document.addEventListener('visibilitychange', via);
    mic.addEventListener('contextmenu', e => e.preventDefault());
    mic.addEventListener('mousedown', e => e.preventDefault());          // la tastiera resta com'è
    mic.addEventListener('click', () => {
      if (tenuto) { tenuto = false; ultimo = 0; return; }
      const n = Date.now(); if (n - ultimo < 450) { ultimo = 0; incolla(); } else ultimo = n;
    });
  })();

  /* ---------- da dove arriva la parola: ognuno lo sceglie sul suo telefono ---------- */
  // «appunti» = solo il tasto Incolla · le altre = in più, legge da sola: pad Lumen, casella di MysterSmith, casella di Inject
  // Goo non si lascia leggere da una pagina web: passa da MysterSmith (WEB-POLLING), quindi stessa casella e stessa chiave.
  // L'indirizzo del pad resta SOLO sul telefono: mai nel codice, che è pubblico.
  const PAD_OGNI_MS = 2000;
  const PAD_FRESCA_MS = 5 * 60000;      // all'apertura vale anche la parola scritta poco prima, se non già usata
  const PAD = {
    lumen: { nome: 'Lumen', chiave: 'words_lumen', pulisci: lumenId, leggi: leggiLumen, manca: 'manca l\u2019indirizzo',
      etichetta: 'Indirizzo del tuo Lumen (resta solo su questo telefono)', vuoto: 'Incolla qui sopra l\u2019indirizzo del tuo Lumen.', no: 'Il Lumen non riconosce questo indirizzo: ricontrollalo.' },
    smith: { nome: 'MysterSmith', chiave: 'words_smith', pulisci: smithChiave, leggi: leggiSmith, manca: 'manca la chiave',
      etichetta: 'La tua chiave di MysterSmith (resta solo su questo telefono)', vuoto: 'Scrivi qui sopra la tua chiave. In MysterSmith è in Settings \u2192 MYSTERSMITH API.', no: 'MysterSmith non riconosce questa chiave: ricontrollala in Settings \u2192 MYSTERSMITH API. Serve anche il suo «API Access».' },
    goo: { nome: 'Goo', chiave: 'words_smith', pulisci: smithChiave, leggi: leggiSmith, manca: 'manca la chiave',
      etichetta: 'Goo passa da MysterSmith: qui va la tua chiave di MysterSmith, non il codice di Goo (resta solo su questo telefono)', vuoto: 'Scrivi qui sopra la tua chiave di MysterSmith. È in Settings \u2192 MYSTERSMITH API.', no: 'MysterSmith non riconosce questa chiave: ricontrollala in Settings \u2192 MYSTERSMITH API. Non è il codice di Goo.' },
    inject: { nome: 'Inject', chiave: 'words_inject', pulisci: injectId, leggi: leggiInject, manca: 'manca il codice',
      etichetta: 'Il tuo codice Inject, o l\u2019indirizzo intero (resta solo su questo telefono)', vuoto: 'Scrivi qui sopra il tuo codice Inject.', no: 'Inject non riconosce questo codice: ricontrollalo.' }
  };
  let fonte = localStorage.getItem('words_fonte'); if (!PAD[fonte]) fonte = 'appunti';
  const codice = () => PAD[fonte] ? localStorage.getItem(PAD[fonte].chiave) || '' : '';
  let padVista = null;       // l'ultimo invio già visto (null = non ho ancora guardato)
  let padPresa = '';         // l'ultima parola caricata dal pad
  let padInCorso = false;
  let padUltima = null;      // l'ultima lettura del pad, tenuta pronta per il tasto «Incolla»
  const padBuona = v => Date.now() - v.quando < PAD_FRESCA_MS && v.firma !== localStorage.getItem('words_lumen_usata');
  const pLumen = $('pLumen'), pSrcMsg = $('pSrcMsg');

  async function leggiLumen(codice) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 4000);
    try {
      const r = await fetch('https://lumen-impra.web.app/' + encodeURIComponent(codice), { cache: 'no-store', signal: ctrl.signal });
      if (r.status === 404) throw new Error('404');
      if (!r.ok) throw new Error('rete');
      const d = await r.json();
      return { parola: primaParola(d.peek), firma: JSON.stringify([d.peek, d.updatedAt]), quando: ((d.updatedAt || {})._seconds || 0) * 1000 };
    } finally { clearTimeout(t); }
  }
  // La casella di MysterSmith non dice a che ora è arrivato un testo: lo ricavo confrontandola con l'ultima volta che l'ho guardata.
  async function leggiSmith(cod) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 4000);
    try {
      const r = await fetch('https://bsmagic.app/api/textbuffer_json.php?action=get&token=' + encodeURIComponent(cod), { cache: 'no-store', signal: ctrl.signal });
      if (!r.ok) throw new Error('rete');
      const d = await r.json();
      if (d.type === 'error' || Array.isArray(d)) throw new Error('404');
      const testi = smithTesti(d), firma = JSON.stringify(['smith', cod, testi.slice(0, 3)]), ora = Date.now();
      return { parola: primaParola(testi[0]), firma, quando: arrivoStimato('words_smith_vista', firma, ora) };
    } finally { clearTimeout(t); }
  }
  function arrivoStimato(dove, firma, ora) {
    let m = null; try { m = JSON.parse(localStorage.getItem(dove)); } catch (e) { /* prima volta */ }
    const quando = m && m.firma === firma ? m.quando : (m && ora - m.vista < PAD_FRESCA_MS ? ora : 0);
    localStorage.setItem(dove, JSON.stringify({ firma, quando, vista: ora }));
    return quando;
  }
  // Inject: neanche lui dà l'ora, ma conta le ricerche (count), quindi si vede anche la stessa parola cercata due volte.
  async function leggiInject(cod) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 4000);
    try {
      const r = await fetch('https://11z.co/_w/' + encodeURIComponent(cod) + '/selection', { cache: 'no-store', signal: ctrl.signal });
      if (r.status === 400 || r.status === 404) throw new Error('404');
      if (!r.ok) throw new Error('rete');
      const d = await r.json(), firma = JSON.stringify(['inject', cod, d.count, d.value]);
      return { parola: primaParola(injectTesto(d)), firma, quando: arrivoStimato('words_inject_vista', firma, Date.now()) };
    } finally { clearTimeout(t); }
  }
  function caricaDalPad(v) {
    if (fintaOn && tasti.length && !fintaFerma) return;      // la sto già scrivendo io di nascosto: comanda la mano
    padVista = v.firma; padPresa = v.parola;
    if (!panel.hidden) { pWord.value = v.parola.toUpperCase(); aggiornaPannello(true); }
    else { eng.setSecret(v.parola, eng.pos); hasScrolled = false; aggiornaPannello(); }
    segnale();
  }
  async function controllaPad() {
    // a richiesta inviata non si guarda più: la parola resta quella
    const f = fonte, cod = codice();
    if (!cod || sent || document.hidden || padInCorso) return;
    padInCorso = true;
    try {
      const v = await PAD[f].leggi(cod);
      if (sent || f !== fonte || cod !== codice()) return;
      padUltima = v;
      if (padVista === null) {        // appena aperta: vale se è fresca e non è quella della routine precedente
        padVista = v.firma;
        if (v.parola && !eng.hasSecret() && padBuona(v)) caricaDalPad(v);
        return;
      }
      if (v.firma === padVista) return;
      padVista = v.firma;
      if (v.parola && v.parola !== padPresa) caricaDalPad(v);       // stessa parola rimandata: non tocca le correzioni a mano
    } catch (e) { /* niente rete: si riprova al prossimo giro */ }
    finally { padInCorso = false; }
  }
  setInterval(controllaPad, PAD_OGNI_MS); controllaPad();
  document.addEventListener('visibilitychange', controllaPad);      // tornando sull'app guarda subito

  function messaggio(el, testo, errore) { el.className = errore ? 'err' : ''; el.textContent = testo; }
  const errorePad = e => e.message === '404' ? PAD[fonte].no : PAD[fonte].nome + ' non risponde: controlla internet.';
  function azzeraPad() { padVista = null; padUltima = null; padPresa = ''; }
  function aggiornaFonte() {
    for (const b of $('pSrc').children) b.classList.toggle('on', b.dataset.s === fonte);
    $('pPadBox').hidden = !PAD[fonte];
    if (PAD[fonte]) { $('pLumenEt').textContent = PAD[fonte].etichetta; pLumen.value = codice(); }
    riepilogo();
  }
  for (const b of $('pSrc').children) b.addEventListener('click', () => {
    salvaCodice(); fonte = b.dataset.s; localStorage.setItem('words_fonte', fonte); azzeraPad(); messaggio(pSrcMsg, ''); aggiornaFonte();
  });
  // ogni fonte ricorda il suo: si può passare da una all'altra senza riscrivere niente
  function salvaCodice() {
    if (!PAD[fonte]) return;
    const c = PAD[fonte].pulisci(pLumen.value);
    if (c === codice()) return;
    localStorage.setItem(PAD[fonte].chiave, c); azzeraPad(); riepilogo();
  }
  pLumen.addEventListener('change', salvaCodice);
  $('pTest').addEventListener('click', async () => {
    salvaCodice();
    const f = fonte, cod = codice();
    if (!cod) return messaggio(pSrcMsg, PAD[f].vuoto, true);
    messaggio(pSrcMsg, 'Provo\u2026');
    try { const v = await PAD[f].leggi(cod); if (f === fonte) messaggio(pSrcMsg, 'Collegato. Ultima parola: ' + (v.parola.toUpperCase() || 'nessuna')); }
    catch (e) { if (f === fonte) messaggio(pSrcMsg, errorePad(e), true); }
  });
  aggiornaFonte();

  /* ---------- finta scrittura: batto la parola vera, sullo schermo esce la frase ---------- */
  // Il primo spazio chiude la parola; da lì in poi ogni tasto fa solo avanzare la frase.
  // Se una parola c'è già (pad, appunti, pannello), i tasti non la toccano: fanno solo avanzare la frase.
  var fintaOn = localStorage.getItem('words_finta') === '1', tasti = [], fintaFerma = false;
  function frase() { return 'Creami una lista di ' + numParole + ' parole casuali in italiano'; }
  prompt_.addEventListener('beforeinput', e => {
    if (!fintaOn || sent) return;
    e.preventDefault();
    if (!tasti.length) fintaFerma = eng.hasSecret();
    if (e.inputType.startsWith('delete')) tasti.pop();
    else for (const c of (e.data || '')) if (tasti.length < frase().length) tasti.push(c);
    if (!fintaFerma) {
      const w = primaParola(tasti.join(''));
      if (w !== eng.secret) { eng.setSecret(w, eng.pos); hasScrolled = false; }
      document.body.classList.toggle('arrivata', !!w && /\S\s/.test(tasti.join('')));      // lo spazio ha chiuso la parola
    }
    prompt_.value = frase().slice(0, tasti.length);
    autosize(); statoBottone(); cursoreInFondo();
  });
  function aggiornaFinta() { for (const b of $('pFinta').children) b.classList.toggle('on', (b.dataset.f === '1') === fintaOn); $('pFintaMsg').hidden = !fintaOn; riepilogo(); }
  for (const b of $('pFinta').children) b.addEventListener('click', () => { fintaOn = b.dataset.f === '1'; localStorage.setItem('words_finta', b.dataset.f); aggiornaFinta(); });
  aggiornaFinta();

  $('pGear').addEventListener('click', () => { pWord.blur(); $('settings').hidden = false; $('settings').scrollTop = 0; });
  $('sClose').addEventListener('click', () => { pLumen.blur(); $('settings').hidden = true; });
  $('pHelp').addEventListener('click', () => { pWord.blur(); $('help').hidden = false; $('help').scrollTop = 0; });
  for (const b of ['hClose', 'hClose2']) $(b).addEventListener('click', () => { $('help').hidden = true; });

  let primaFrase = '', primaParolaMenu = '';       // com'erano le cose entrando nel menu
  function apriPannello() {
    primaFrase = frase(); primaParolaMenu = eng.secret;
    const pr = getComputedStyle($('envProbe'));
    $('pVer').textContent = 'versione ' + VERSIONE_APP + ' · alto ' + pr.paddingTop + ' · basso ' + pr.paddingBottom + ' · schermo ' + innerHeight + '/' + screen.height;
    $('pPasteMsg').textContent = ''; $('pPasteMsg').className = '';
    pWord.value = eng.secret.toUpperCase(); posScelta = eng.pos; pTimer.value = timerSec;
    panel.hidden = false; aggiornaPannello(true);
    setTimeout(() => pWord.focus(), 50);
  }
  // il colpo d'occhio nella prima pagina: si legge qui, si cambia nelle impostazioni
  function riepilogo() {
    const voci = [['Lista', numParole + ' parole'], ['Posizione', eng.pos + 'ª lettera'], ['Timer', timerSec ? timerSec + ' secondi' : 'spento'],
      ['Arriva da', PAD[fonte] ? PAD[fonte].nome + (codice() ? '' : ', ' + PAD[fonte].manca) : 'Appunti'], ['Finta scrittura', fintaOn ? 'accesa' : 'spenta']];
    $('pRiep').innerHTML = voci.map(v => '<div><span>' + v[0] + '</span><b>' + v[1] + '</b></div>').join('');
  }
  function aggiornaPannello(rileggi) {
    if (rileggi) {
      const w = cleanSecret(pWord.value);
      if (w !== eng.secret || posScelta !== eng.pos) { eng.setSecret(w, posScelta); hasScrolled = false; if (listEl) render(false); }
    }
    for (const b of pPos.children) b.classList.toggle('on', +b.dataset.p === eng.pos);
    for (const b of pNum.children) b.classList.toggle('on', +b.dataset.n === numParole);
    riepilogo(); segnaPuntini();
    $('pState').textContent = eng.hasSecret() ? ('lettera ' + (eng.current + 1) + ' di ' + eng.count()) : 'nessuna parola';
    $('pPreview').innerHTML = eng.secret.split('').map((c, i) => '<span class="' + (i === eng.current ? 'cur' : '') + '">' + c.toUpperCase() + '</span>').join('') || '—';
    $('pReport').innerHTML = eng.hasSecret()
      ? 'Parole disponibili in posizione ' + eng.pos + ': ' + eng.report().map(r => '<span class="' + (r.n < MIN_PAROLE ? 'low' : '') + '">' + r.ch.toUpperCase() + ' ' + r.n + '</span>').join(' · ')
      : '';
  }
  // «Indietro»: esco e la chat resta com'era; parola e impostazioni restano salvate
  function tornaAllaChat() {
    aggiornaPannello(true);
    panel.hidden = true; pWord.blur(); segnale();
    if (sent) return;
    if (eng.secret !== primaParolaMenu) fintaFerma = eng.hasSecret();
    if (!fintaOn) tasti = [];
    // se la frase era già scritta (tutta o in parte) e ho cambiato il numero di parole, la tengo giusta
    if (tasti.length) { tasti.length = Math.min(tasti.length, frase().length); prompt_.value = frase().slice(0, tasti.length); }
    else if (prompt_.value === primaFrase) { prompt_.value = frase(); if (fintaOn) { tasti = Array(frase().length).fill('x'); fintaFerma = true; } }
    autosize(); statoBottone();
    prompt_.focus({ preventScroll: true });
    cursoreInFondo(); setTimeout(cursoreInFondo, 60);
  }
  // «Fatto»: esco con la frase pronta da inviare
  function chiudiPannello() {
    aggiornaPannello(true);
    panel.hidden = true; pWord.blur(); segnale();
    if (sent) return;                // a lista partita non c'è più niente da scrivere
    // la frase si completa da sola
    // la frase esce sempre intera, anche se Antonio non ha scritto niente
    // Con la finta scrittura: se la parola c'è già, frase pronta lo stesso (altri tasti non la rovinano); se manca, campo vuoto per batterla.
    const pronta = !fintaOn || eng.hasSecret();
    tasti = fintaOn && pronta ? Array(frase().length).fill('x') : []; fintaFerma = pronta;
    prompt_.value = pronta ? frase() : '';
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

  // la copia offline la gestisce la pagina d'ingresso (../sw.js)
})();
