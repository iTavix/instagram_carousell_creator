/* ════════ AGGIORNAMENTO AUTOMATICO DELL'APP ════════
   Quando su GitHub Pages esce una versione nuova (Last-Modified della pagina più recente di
   document.lastModified della pagina aperta) l'app si ricarica da sola, ma SOLO in momenti sicuri:
   - all'apertura, se non hai ancora toccato niente;
   - quando torni sull'app dopo essere passato ad altro (il lavoro è già stato salvato da
     flushAllSaves su visibilitychange→hidden; si risalva comunque prima di ricaricare).
   Mai durante un'esportazione, con una finestra aperta (.modal.active), mentre scrivi in un campo
   o mentre è aperta la scelta delle foto/video. Se la novità arriva mentre lavori, si aspetta il
   prossimo ritorno sull'app e compare un avviso. Controllo leggero: solo HEAD, niente download. */
(() => {
    const caricata = Date.parse(document.lastModified);
    if (!caricata || !window.fetch) return;
    const K = 'igc-ricarica';
    let nuova = false, avvisato = false, toccato = false, sceltaFile = 0, controllo = false;

    addEventListener('pointerdown', () => { toccato = true; }, {capture: true, passive: true});
    addEventListener('keydown', () => { toccato = true; }, {capture: true, passive: true});
    // scelta foto/video aperta: su iPhone può nascondere la pagina, al ritorno arriva il "change"
    document.addEventListener('click', e => { if (e.target && e.target.matches && e.target.matches('input[type=file]')) sceltaFile = Date.now(); }, true);
    document.addEventListener('change', e => { if (e.target && e.target.matches && e.target.matches('input[type=file]')) sceltaFile = 0; }, true);
    document.addEventListener('cancel', e => { if (e.target && e.target.matches && e.target.matches('input[type=file]')) sceltaFile = 0; }, true);

    const sicuro = () => {
        try { if (typeof _appResetting !== 'undefined' && _appResetting) return false; } catch (_) {}
        try { if (typeof state !== 'undefined' && state.isExporting) return false; } catch (_) {}
        if (document.hidden) return false;
        if (document.querySelector('.modal.active')) return false;
        if (sceltaFile && Date.now() - sceltaFile < 5 * 60 * 1000) return false;
        const a = document.activeElement;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'file') return false;
        if (a && a.isContentEditable) return false;
        return true;
    };

    const ricarica = () => {
        try { if (typeof flushAllSaves === 'function') flushAllSaves(); } catch (_) {}
        // lascia finire le scritture in IndexedDB prima di ricaricare
        setTimeout(() => { if (sicuro()) location.reload(); }, 600);
    };

    const verifica = async () => {
        if (nuova || controllo || !navigator.onLine) return nuova;
        controllo = true;
        try {
            const r = await fetch(location.pathname + '?v=' + Date.now(), {method: 'HEAD', cache: 'no-store'});
            const lm = Date.parse(r.headers.get('last-modified') || '');
            if (r.ok && lm && lm > caricata + 1000) {
                let gia = null; try { gia = sessionStorage.getItem(K); } catch (_) {}
                if (gia !== String(lm)) { nuova = true; try { sessionStorage.setItem(K, String(lm)); } catch (_) {} }
            }
        } catch (_) {} finally { controllo = false; }
        return nuova;
    };

    // momento sicuro: all'avvio prima di toccare l'app, o al ritorno sull'app
    const prova = async quando => {
        if (!(await verifica())) return;
        if ((quando === 'avvio' && !toccato || quando === 'ritorno') && sicuro()) { ricarica(); return; }
        if (!avvisato && typeof toast === 'function') {
            avvisato = true;
            toast('È disponibile una versione nuova dell\'app: si aggiorna da sola quando torni qui dopo essere passato ad altro.', 'info', 6000);
        }
    };

    addEventListener('load', () => setTimeout(() => prova('avvio'), 1500));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) prova('ritorno'); });
    addEventListener('pageshow', e => { if (e.persisted) prova('ritorno'); });
    setInterval(() => { if (!document.hidden) prova('lavoro'); }, 10 * 60 * 1000);
})();
