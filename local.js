/* Où vont les scores. Même interface que Firestore : db.doc(chemin).set/get/delete, db.collection(nom).onSnapshot.
   Avec le lien familial (#famille=CODE) : carnet partagé en direct. Sans lui : stockage de ce navigateur. */
(() => {
  const KEY = 'theroudus-db', FAM = 'theroudus-famille', WAIT = 'carnet-attente', SEED = window.SEED || {};
  const codeOf = t => (t.match(/famille=([\w-]{20,})/) || [])[1];
  let S = { docs: {}, gone: [] }, code = codeOf(location.hash);
  try { S = JSON.parse(localStorage.getItem(KEY)) || S } catch {}
  try {
    const old = localStorage.getItem(FAM);
    if (code && code !== old) {
      /* premier passage au carnet partagé : ce qui a été noté sur ce téléphone rejoint la file d'envoi de l'appli */
      const P = JSON.parse(localStorage.getItem(WAIT) || '{}');
      for (const k in S.docs) if (S.docs[k].updated !== SEED[k]?.updated) P[k] ??= { doc: S.docs[k], base: SEED[k]?.updated ?? 0 };
      localStorage.setItem(WAIT, JSON.stringify(P));
      localStorage.setItem(FAM, code);
    }
    code ||= old;
  } catch {}
  addEventListener('hashchange', () => codeOf(location.hash) && location.reload());

  function local() {
    for (const k in SEED) if (!S.gone.includes(k) && (!S.docs[k] || (S.docs[k].updated || 0) < SEED[k].updated)) S.docs[k] = SEED[k];
    const subs = [];
    const save = () => localStorage.setItem(KEY, JSON.stringify(S));
    const emit = () => subs.forEach(f => f());
    const snap = k => ({ id: k.split('/')[1], exists: k in S.docs, data: () => S.docs[k], metadata: { fromCache: false } });
    return {
      doc: k => ({
        get: async () => snap(k),
        set: async d => { S.docs[k] = d; S.gone = S.gone.filter(x => x !== k); save(); emit() },
        delete: async () => { delete S.docs[k]; S.gone.push(k); save(); emit() }
      }),
      collection: c => ({ onSnapshot(next) {
        const f = () => next({ docs: Object.keys(S.docs).filter(k => k.startsWith(c + '/')).map(snap), metadata: { fromCache: false } });
        subs.push(f); setTimeout(f);
      } })
    };
  }

  async function shared() {
    S = { docs: {} }; /* copie de ce que le serveur a envoyé */
    const V = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
    const [{ initializeApp }, F] = await Promise.all([import(V + 'app.js'), import(V + 'firestore.js')]);
    /* clé web publique par nature : ce sont firestore.rules et le code familial qui protègent les scores */
    const fs = F.getFirestore(initializeApp({ projectId: 'theroudus', appId: '1:496845858208:web:1bed6de11320428f58b0c5', apiKey: 'AIzaSyBogEK-q90WWG-RCZ5OKtCAaun4hNk7P4I', authDomain: 'theroudus.firebaseapp.com' }));
    const ref = k => F.doc(fs, 'familles', code, ...k.split('/')), again = {};
    /* hors ligne, échouer tout de suite : l'appli garde la modification et la renvoie au retour du réseau */
    const online = () => { if (!navigator.onLine) throw new Error('hors ligne') };
    return {
      doc: k => ({
        get: async () => { online(); const q = await F.getDoc(ref(k)); if (q.exists()) S.docs[k] = q.data(); return { exists: q.exists(), data: () => q.data() } },
        set: async d => {
          online();
          const base = S.docs[k]?.updated;
          await F.runTransaction(fs, async t => {
            const s = (await t.get(ref(k))).data();
            let out = d;
            /* un autre téléphone a écrit entre-temps : garder ses manches et les nôtres */
            if (s?.rounds && d.rounds && s.updated !== base && s.updated !== d.updated) {
              const mine = new Map(d.rounds.map(r => [r.id, r])), seen = new Set(s.rounds.map(r => r.id));
              out = { ...d, rounds: [...s.rounds.map(r => mine.get(r.id) || r), ...d.rounds.filter(r => !seen.has(r.id))], updated: Math.max(s.updated, d.updated) + 1 };
            }
            t.set(ref(k), out);
          });
          /* l'appli vient de reprendre sa propre version : lui redonner celle du serveur si elle est déjà arrivée */
          if (S.docs[k]?.updated !== base) setTimeout(() => again[k.split('/')[0]]?.());
        },
        delete: async () => { online(); await F.deleteDoc(ref(k)) }
      }),
      collection: c => ({ onSnapshot(next, fail) {
        F.onSnapshot(F.collection(fs, 'familles', code, c), { includeMetadataChanges: true }, q => {
          for (const k in S.docs) if (k.startsWith(c + '/')) delete S.docs[k];
          q.docs.forEach(d => S.docs[c + '/' + d.id] = d.data());
          again[c] = () => next(q); next(q);
        }, fail);
      } })
    };
  }

  const ready = code ? shared() : Promise.resolve(local());
  ready.catch(() => {});
  window.claude = { use: async n => n === 'db' ? ready : null };

  addEventListener('DOMContentLoaded', () => {
    const box = document.createElement('div');
    box.className = 'w'; box.style.marginTop = '24px';
    box.innerHTML = (code
      ? '<p class="m" style="margin:0 4px 10px">Carnet partagé : chaque manche s’enregistre et s’affiche chez toute la famille.</p>'
      : '<p class="m" style="margin:0 4px 10px">Ces scores restent sur cet appareil. Pour jouer avec la famille, colle ici le lien familial.</p><form class="row" id="bk-join" style="margin-bottom:10px"><input class="gr" style="width:auto" aria-label="Lien familial" placeholder="Lien familial" autocomplete="off"><button>Rejoindre</button></form>')
      + '<div class="row"><button id="bk-out">Exporter</button><button id="bk-in">Importer</button><input id="bk-file" type="file" accept=".json,application/json" hidden></div><p class="m" id="bk-msg" role="status" style="margin:8px 4px"></p>';
    document.getElementById('app').after(box);
    const msg = t => box.querySelector('#bk-msg').textContent = t, file = box.querySelector('#bk-file'), join = box.querySelector('#bk-join');
    if (join) join.onsubmit = ev => {
      ev.preventDefault();
      const c = codeOf(join.querySelector('input').value);
      if (c) location.hash = 'famille=' + c; else msg('Ce lien n’est pas le lien familial complet.');
    };
    box.querySelector('#bk-out').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S.docs)], { type: 'application/json' }));
      a.download = 'scores-theroudus.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    box.querySelector('#bk-in').onclick = () => file.click();
    file.onchange = async () => {
      let d, n = 0;
      try { d = JSON.parse(await file.files[0].text()) } catch { msg('Ce fichier n’est pas une sauvegarde valide.') }
      try {
        const db = await ready;
        for (const k in d) if (/^(players|games|tables)\/[\w.-]+$/.test(k) && d[k] && typeof d[k] === 'object' && (!S.docs[k] || (S.docs[k].updated || 0) < (d[k].updated || 0))) { await db.doc(k).set(d[k]); n++ }
        if (d) msg(n ? n + ' éléments importés.' : 'Rien de nouveau dans ce fichier.');
      } catch { msg('Import interrompu (' + n + ' éléments enregistrés). Vérifie le réseau et réessaie.') }
      file.value = '';
    };
  });
})();
