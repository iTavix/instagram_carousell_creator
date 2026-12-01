/* =====================================================================
   PUBBLICA SUL SITO iTavix (itavix.github.io/sito)
   Modulo separato: NON modifica nulla dell'app. Legge soltanto
   - le slide già esportate (state.renderedBlobs)
   - la copertina (getCoverSlide) per titolo e testo
   e aggiunge un pulsante nella finestra "Slide Pronte!".
   Pubblica con un unico commit sul repository iTavix/sito: immagini in
   galleria/<id>/NN.jpg e scheda del post in dati/contenuti.json.
   Il token GitHub è lo stesso dell'"Area riservata" del sito e resta solo
   su questo dispositivo (localStorage 'itavix-sito-token').
   Se qualcosa va storto qui dentro, l'app continua a funzionare come prima.
   ===================================================================== */
(() => {
  try {
    const REPO = 'iTavix/sito', API = 'https://api.github.com/repos/' + REPO;
    const FILE = 'dati/contenuti.json', TK = 'itavix-sito-token', SITO = 'https://itavix.github.io/sito/';
    const PAGINA = {Post: 'galleria', 'LEGO Ideas': 'lego-ideas', MOC: 'rebrickable', Strumento: 'strumenti'};

    const modal = document.getElementById('share-modal');
    const riga = document.getElementById('btn-native-share') && document.getElementById('btn-native-share').parentElement;
    if (!modal || !riga) return;

    /* ---------- stile (prefisso ps-, nessun conflitto con l'app) ---------- */
    const css = document.createElement('style');
    css.textContent = `
      .ps-btn{width:100%;margin-top:10px;padding:12px 16px;border-radius:12px;border:1.5px solid #e3000b;background:#fff;color:#e3000b;font:600 15px -apple-system,BlinkMacSystemFont,Inter,sans-serif;cursor:pointer}
      .ps-btn:disabled{opacity:.45;cursor:default}
      .ps-ov{position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:16px}
      .ps-ov.on{display:flex}
      .ps-box{background:#fff;color:#1d1d1f;border-radius:22px;width:min(560px,100%);max-height:92vh;overflow:auto;padding:22px;font:15px/1.45 -apple-system,BlinkMacSystemFont,Inter,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.3)}
      .ps-box h3{margin:0 0 6px;font-size:21px;font-weight:700;letter-spacing:-.02em}
      .ps-box p{margin:0 0 12px;color:#6e6e73;font-size:14px}
      .ps-box label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}
      .ps-box input,.ps-box textarea,.ps-box select{width:100%;box-sizing:border-box;font:16px/1.4 inherit;font-family:inherit;border:0;border-radius:12px;background:#f2f2f7;padding:11px 12px;color:#1d1d1f}
      .ps-thumbs{display:flex;gap:8px;overflow-x:auto;padding:4px 0 8px}
      .ps-thumbs img{height:110px;border-radius:10px;flex:none;box-shadow:0 1px 4px rgba(0,0,0,.15)}
      .ps-row{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}
      .ps-row button{flex:1;min-height:46px;border-radius:12px;border:0;font:600 15px inherit;font-family:inherit;cursor:pointer;background:#e9e9ee;color:#1d1d1f}
      .ps-row .ps-ok{background:#e3000b;color:#fff;flex:2}
      .ps-msg{margin-top:12px;font-size:14px;color:#6e6e73;min-height:1.2em;white-space:pre-line}
      .ps-msg a{color:#0071e3}
      .ps-esci{background:none;border:0;color:#6e6e73;text-decoration:underline;font:13px inherit;font-family:inherit;cursor:pointer;margin-top:10px;padding:0}`;
    document.head.appendChild(css);

    /* ---------- utilità ---------- */
    let tok = null;
    const leggiTok = () => { try { tok = localStorage.getItem(TK); } catch (e) { tok = null; } return tok; };
    const gh = (path, opt = {}) => fetch(API + path, Object.assign({}, opt, {cache: 'no-store', headers: {'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + tok}}));
    const ghJ = async (path, opt) => { const r = await gh(path, opt); if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; } return r.json(); };
    const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
    const blob64 = b => new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = ko; fr.readAsDataURL(b); });
    const pulisci = s => (typeof stripAccentMarks === 'function' ? stripAccentMarks(s || '') : (s || '')).replace(/\s*\n\s*/g, ' ').trim();
    const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'post';
    const oggi = () => new Date().toISOString().slice(0, 10);
    const immagini = () => ((typeof state !== 'undefined' && state.renderedBlobs) || []).filter(f => f && /^image\//.test(f.type));
    const video = () => ((typeof state !== 'undefined' && state.renderedBlobs) || []).filter(f => f && /^video\//.test(f.type)).length;

    /* JPEG 1080 px di larghezza massima, qualità 0,82: leggero per il sito */
    const comeJpeg = async f => {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 1080 / bmp.width), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .82));
      cv.width = cv.height = 0; /* libera subito la memoria (iPhone) */
      return {b64: await blob64(b), w, h};
    };

    /* ---------- interfaccia ---------- */
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ps-btn'; btn.textContent = 'Pubblica sul sito iTavix';
    riga.insertAdjacentElement('afterend', btn);

    const ov = document.createElement('div');
    ov.className = 'ps-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `<div class="ps-box">
      <div id="ps-login" hidden>
        <h3>Collega il sito</h3>
        <p>Incolla il token GitHub del sito (lo stesso dell'Area riservata). Resta salvato solo su questo dispositivo.</p>
        <label for="ps-tok">Token GitHub</label><input id="ps-tok" type="password" autocomplete="off" spellcheck="false">
        <div class="ps-row"><button type="button" id="ps-lx">Annulla</button><button type="button" class="ps-ok" id="ps-lok">Collega</button></div>
        <div class="ps-msg" id="ps-lm" role="status"></div>
      </div>
      <div id="ps-form" hidden>
        <h3>Pubblica sul sito</h3>
        <p id="ps-info"></p>
        <div class="ps-thumbs" id="ps-th"></div>
        <label for="ps-tipo">Sezione</label>
        <select id="ps-tipo"><option value="Post">Galleria (post Instagram)</option><option value="LEGO Ideas">LEGO Ideas</option><option value="MOC">Rebrickable (MOC)</option><option value="Strumento">Strumenti</option></select>
        <label for="ps-t">Titolo</label><input id="ps-t" maxlength="140">
        <label for="ps-d">Testo</label><textarea id="ps-d" rows="5" maxlength="3000"></textarea>
        <label for="ps-g">Tag (separati da virgola)</label><input id="ps-g" placeholder="News, Botanicals">
        <label for="ps-l">Link (facoltativo)</label><input id="ps-l" type="url" inputmode="url" placeholder="https://">
        <p style="margin-top:10px">Titolo e testo vanno in italiano e in inglese: potrai tradurli dopo dall'Area riservata del sito.</p>
        <div class="ps-row"><button type="button" id="ps-x">Annulla</button><button type="button" class="ps-ok" id="ps-ok">Pubblica</button></div>
        <div class="ps-msg" id="ps-m" role="status"></div>
        <button type="button" class="ps-esci" id="ps-esci">Scollega il sito da questo dispositivo</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    const $ = id => document.getElementById(id);
    const chiudi = () => { ov.classList.remove('on'); };
    let urls = [];

    const aggiornaBtn = () => {
      const n = immagini().length;
      btn.disabled = !n;
      btn.textContent = n ? `Pubblica sul sito iTavix (${n} ${n === 1 ? 'immagine' : 'immagini'})` : 'Pubblica sul sito iTavix';
    };
    new MutationObserver(() => { if (modal.classList.contains('active')) aggiornaBtn(); }).observe(modal, {attributes: true, attributeFilter: ['class']});

    /* tag del tema dedotti da titolo e testo della copertina (es. "Icons", "Dune"), dopo "News" */
    const TEMI = [
      [/star\s*wars|jedi|mandalorian|grogu/i, 'Star Wars'], [/harry\s*potter|hogwarts|gryffindor|grifondoro/i, 'Harry Potter'],
      [/marvel|avengers|spider[- ]?man/i, 'Marvel'], [/batman|gotham|\bdc\b/i, 'DC'], [/\bicons\b/i, 'Icons'], [/\bideas\b/i, 'Ideas'],
      [/technic/i, 'Technic'], [/ninjago/i, 'Ninjago'], [/\bcity\b/i, 'City'], [/botanic/i, 'Botanicals'], [/architecture/i, 'Architecture'],
      [/speed\s*champions/i, 'Speed Champions'], [/\bf1\b|formula\s*1/i, 'F1'], [/minecraft/i, 'Minecraft'], [/super\s*mario/i, 'Super Mario'],
      [/zelda/i, 'Zelda'], [/jurassic/i, 'Jurassic World'], [/disney/i, 'Disney'], [/friends/i, 'Friends'], [/creator/i, 'Creator'],
      [/modular/i, 'Modular'], [/\bcastle\b|castello/i, 'Castle'], [/pirat/i, 'Pirates'], [/\bdune\b/i, 'Dune'],
      [/lord\s*of\s*the\s*rings|signore\s*degli\s*anelli/i, 'Lord of the Rings'], [/minifig/i, 'Minifigures'], [/\bucs\b/i, 'UCS'], [/\bgwp\b/i, 'GWP']
    ];
    const temi = txt => TEMI.filter(([rx]) => rx.test(txt || '')).map(([, n]) => n);

    const apriForm = () => {
      const imgs = immagini();
      urls.forEach(u => URL.revokeObjectURL(u)); urls = imgs.map(f => URL.createObjectURL(f));
      $('ps-th').innerHTML = urls.map(u => `<img src="${u}" alt="">`).join('');
      const v = video();
      $('ps-info').textContent = (imgs.length === 1 ? '1 immagine pronta.' : `${imgs.length} immagini pronte.`) + (v ? ` ${v} video non ${v === 1 ? 'viene pubblicato' : 'vengono pubblicati'}: il sito mostra solo immagini.` : '');
      let c = null; try { c = typeof getCoverSlide === 'function' ? getCoverSlide() : null; } catch (e) {}
      $('ps-t').value = c ? pulisci(c.title) : '';
      $('ps-d').value = c ? [pulisci(c.body), c.source ? pulisci(c.source) : ''].filter(Boolean).join(' · ') : '';
      $('ps-g').value = ['News', ...temi(c ? [c.title, c.body].join(' ') : '')].join(', '); $('ps-l').value = ''; $('ps-m').textContent = '';
      $('ps-ok').disabled = false;
      $('ps-login').hidden = true; $('ps-form').hidden = false; ov.classList.add('on'); $('ps-t').focus();
    };
    const apriLogin = () => { $('ps-tok').value = ''; $('ps-lm').textContent = ''; $('ps-form').hidden = true; $('ps-login').hidden = false; ov.classList.add('on'); $('ps-tok').focus(); };

    btn.addEventListener('click', () => { if (!immagini().length) return; leggiTok() ? apriForm() : apriLogin(); });
    $('ps-x').addEventListener('click', chiudi);
    $('ps-lx').addEventListener('click', chiudi);
    ov.addEventListener('click', e => { if (e.target === ov) chiudi(); });
    $('ps-esci').addEventListener('click', () => { try { localStorage.removeItem(TK); } catch (e) {} tok = null; chiudi(); });
    $('ps-lok').addEventListener('click', async () => {
      const v = $('ps-tok').value.trim(); if (!v) return;
      $('ps-lm').textContent = 'Verifica in corso…'; tok = v;
      try { await ghJ('/contents/' + FILE + '?ref=main'); try { localStorage.setItem(TK, v); } catch (e) {} apriForm(); }
      catch (e) { tok = null; $('ps-lm').textContent = 'Token non valido o senza accesso al repository del sito.'; }
    });

    /* ---------- pubblicazione: un solo commit con immagini + scheda ---------- */
    const pubblica = async (post, files) => {
      for (let tentativo = 0; tentativo < 2; tentativo++) {
        const ref = await ghJ('/git/ref/heads/main');
        const base = await ghJ('/git/commits/' + ref.object.sha);
        const f = await ghJ('/contents/' + FILE + '?ref=main');
        const lista = JSON.parse(b64d(f.content));
        let id = post.id, k = 2; while (lista.some(c => c.id === id)) id = post.id + '-' + k++;
        const dir = 'galleria/' + id + '/';
        const scheda = Object.assign({}, post, {id, img: dir + files[0].nome, imgs: files.map(x => dir + x.nome)});
        const json = '[\n' + [scheda, ...lista].map(c => '  ' + JSON.stringify(c)).join(',\n') + '\n]\n';
        const tree = [];
        for (const x of files) {
          const b = await ghJ('/git/blobs', {method: 'POST', body: JSON.stringify({content: x.b64, encoding: 'base64'})});
          tree.push({path: dir + x.nome, mode: '100644', type: 'blob', sha: b.sha});
        }
        tree.push({path: FILE, mode: '100644', type: 'blob', content: json});
        const t = await ghJ('/git/trees', {method: 'POST', body: JSON.stringify({base_tree: base.tree.sha, tree})});
        const cm = await ghJ('/git/commits', {method: 'POST', body: JSON.stringify({message: 'Nuovo post dall\'app caroselli: ' + scheda.it.t, tree: t.sha, parents: [ref.object.sha]})});
        const r = await gh('/git/refs/heads/main', {method: 'PATCH', body: JSON.stringify({sha: cm.sha, force: false})});
        if (r.ok) return scheda;
        if (r.status !== 422) throw new Error('GitHub ' + r.status);
        /* 422 = il sito è cambiato nel frattempo: si riparte dallo stato aggiornato */
      }
      throw new Error('conflitto');
    };

    $('ps-ok').addEventListener('click', async () => {
      const t = $('ps-t').value.trim(), d = $('ps-d').value.trim(), link = $('ps-l').value.trim();
      const tag = $('ps-g').value.split(',').map(x => x.trim()).filter(Boolean);
      const m = $('ps-m');
      if (!t) { m.textContent = 'Il titolo non può essere vuoto.'; return; }
      if (link && !/^https:\/\/\S+$/.test(link)) { m.textContent = 'Il link deve iniziare con https://'; return; }
      $('ps-ok').disabled = true;
      try {
        m.textContent = 'Preparo le immagini…';
        const imgs = immagini(), files = [];
        for (let i = 0; i < imgs.length; i++) { const j = await comeJpeg(imgs[i]); files.push(Object.assign(j, {nome: String(i + 1).padStart(2, '0') + '.jpg'})); }
        const tipo = $('ps-tipo').value;
        const post = {id: oggi() + '-' + slug(t), tipo, it: {t, d, tag}, en: {t, d, tag}};
        if (Math.abs(files[0].w / files[0].h - .8) > .05) post.fit = 'contain';
        if (link) post.link = link;
        m.textContent = 'Pubblico sul sito…';
        const fatto = await pubblica(post, files);
        const url = SITO + '#' + (PAGINA[tipo] || 'galleria');
        m.innerHTML = `Pubblicato! Sarà online tra 1–2 minuti.\n<a href="${url}" target="_blank" rel="noopener">Apri il sito ↗</a>`;
        $('ps-x').textContent = 'Chiudi';
        try { if (typeof toast === 'function') toast('Post pubblicato sul sito', 'info'); } catch (e) {}
        void fatto;
      } catch (e) {
        $('ps-ok').disabled = false;
        if (e.status === 401) { try { localStorage.removeItem(TK); } catch (er) {} m.textContent = 'Il token non è più valido: ricollega il sito.'; }
        else if (e.message === 'conflitto') m.textContent = 'Il sito è stato modificato nello stesso momento. Riprova.';
        else m.textContent = 'Non sono riuscita a pubblicare (' + (e.message || 'errore') + '). Le slide restano salvate: puoi riprovare.';
      }
    });
  } catch (e) {
    try { console.warn('[pubblica-sito] disattivato:', e); } catch (er) {}
  }
})();
