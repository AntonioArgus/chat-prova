// Il motore di Words: niente schermo qui dentro, solo le regole. Si prova da terminale con `node test.js`.
(function (root) {
  function norm(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function cleanSecret(s) { return norm(s).replace(/[^a-z]/g, ''); }

  // la prima parola di un testo, ripulita (dagli appunti o dal pad)
  function primaParola(t) { return cleanSecret((typeof t === 'string' ? t : '').trim().split(/\s+/)[0] || ''); }
  // dall'indirizzo del Lumen (o dal solo codice) ricava il codice personale: è l'ultimo pezzo
  function lumenId(s) {
    const t = (s || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
    const pezzi = t.split('/'), id = pezzi[pezzi.length - 1];
    if (pezzi.length === 1 && id.includes('.')) return '';      // solo il nome del sito, senza codice
    return /^[\w-]+$/.test(id) ? id : '';
  }

  // la chiave di MysterSmith: da sola, o dentro l'indirizzo completo (…token=CHIAVE oppure …/api/get/CHIAVE)
  function smithChiave(s) {
    const t = (s || '').trim(), m = t.match(/[?&]token=([^&\s#]+)/) || t.match(/\/api\/(?:get|push[^/]*)\/([^/?#\s]+)/), k = m ? m[1] : t;
    return /^[\w-]+$/.test(k) ? k : '';
  }
  // dalla casella di MysterSmith (text_1 = il più recente): i testi veri, senza le risposte dell'IA, con «+» al posto degli spazi
  function smithTesti(d) {
    const out = [];
    for (let i = 1; d && typeof d['text_' + i] === 'string'; i++) {
      if (d['type_' + i] === 'aiprompt') continue;
      let t = d['text_' + i].replace(/\+/g, ' ');
      try { t = decodeURIComponent(t); } catch (e) { /* un % qualsiasi */ }
      out.push(t.trim());
    }
    return out;
  }

  // il codice Inject: da solo, o dentro un indirizzo (qq1.us/CODICE, 11z.co/CODICE/album, 11z.co/_w/CODICE/selection)
  function injectId(s) {
    const t = (s || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, ''), pezzi = t.split('/');
    const id = pezzi.length === 1 ? t : pezzi[1] === '_w' ? pezzi[2] || '' : pezzi[1];
    return /^[\w-]+$/.test(id) ? id : '';
  }
  // l'ultima ricerca di Inject: solo testo vero (a volte la casella contiene l'indirizzo di un'immagine)
  function injectTesto(d) {
    const t = d && typeof d.value === 'string' ? d.value.trim() : '';
    return /^[a-z]+:\/\//i.test(t) ? '' : t;
  }
  // quanti dei tre puntini accendere: 1 = tocca alla terzultima lettera, 2 = alla penultima, 3 = all'ultima
  function puntini(quante, attuale) { return quante ? Math.max(0, Math.min(3, attuale - quante + 4)) : 0; }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffled(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // «mille» → 1000, «500» → 500, «cento» → 100; altrimenti 1000
  function parseCount(text) {
    const t = norm(text || '');
    const d = t.match(/\d[\d.]*/);
    if (d) { const n = parseInt(d[0].replace(/\./g, ''), 10); if (n > 0) return n; }
    if (/duemila/.test(t)) return 2000;
    if (/tremila/.test(t)) return 3000;
    if (/cinquemila/.test(t)) return 5000;
    if (/mille/.test(t)) return 1000;
    if (/cinquecento/.test(t)) return 500;
    if (/cento/.test(t)) return 100;
    return 1000;
  }

  function Engine(words, seed) {
    this.setWords(words);
    this.seed = seed == null ? (Math.random() * 4294967296) >>> 0 : seed;
    this.secret = '';      // le lettere da far uscire
    this.pos = 3;          // in che posizione della parola scelta
    this.current = 0;      // a che lettera siamo
    this._cache = {};
  }
  // sostituisce il dizionario (lo teniamo anche già «senza accenti» per non rifarlo a ogni ricerca)
  Engine.prototype.setWords = function (words) {
    this.words = words.map(w => w.toLowerCase());
    this.nw = this.words.map(norm);
    this._cache = {};
  };
  Engine.prototype.setSecret = function (word, pos) {
    this.secret = cleanSecret(word);
    this.pos = Math.max(1, Math.min(9, pos | 0 || 3));
    this.current = 0;
    this._cache = {};
  };
  Engine.prototype.hasSecret = function () { return this.secret.length > 0; };
  Engine.prototype.count = function () { return this.secret.length; };
  // le parole che hanno la lettera `ch` nella posizione `pos`
  Engine.prototype.bucket = function (ch, pos) {
    pos = pos || this.pos;
    const out = [], nw = this.nw;
    for (let i = 0; i < nw.length; i++) if (nw[i].length >= pos && nw[i][pos - 1] === ch) out.push(this.words[i]);
    return out;
  };
  // quante parole abbiamo per ciascuna lettera del segreto (per avvisare se sono poche)
  Engine.prototype.report = function () {
    return this.secret.split('').map(ch => ({ ch, n: this.bucket(ch).length }));
  };
  Engine.prototype._list = function (letterIdx) {
    if (this._cache[letterIdx]) return this._cache[letterIdx];
    const rnd = mulberry32((this.seed + letterIdx * 7919) >>> 0);
    let base;
    if (this.hasSecret() && letterIdx < this.secret.length) base = this.bucket(this.secret[letterIdx]);
    else base = this.words;                         // senza segreto: lista libera
    if (!base.length) base = this.words;
    return (this._cache[letterIdx] = shuffled(base, rnd));
  };
  // la parola da mostrare alla riga `rowIdx` mentre si serve la lettera `letterIdx`
  Engine.prototype.wordFor = function (letterIdx, rowIdx) {
    const l = this._list(letterIdx);
    return l[rowIdx % l.length];
  };
  Engine.prototype.next = function () { if (this.current < this.count() - 1) { this.current++; return true; } return false; };
  Engine.prototype.prev = function () { if (this.current > 0) { this.current--; return true; } return false; };
  Engine.prototype.restart = function () { this.current = 0; };

  const api = { Engine, norm, cleanSecret, parseCount, primaParola, lumenId, smithChiave, smithTesti, injectId, injectTesto, puntini };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WordsEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
