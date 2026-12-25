/* Remplace la base partagée de Claude par le stockage du navigateur.
   Même interface que Firestore : db.doc(chemin).set/get/delete, db.collection(nom).onSnapshot.
   Pour partager les scores entre téléphones, c'est ce fichier qu'il faut remplacer. */
(() => {
  const KEY = 'theroudus-db';
  let S = { docs: {}, gone: [] };
  try { S = JSON.parse(localStorage.getItem(KEY)) || S } catch {}
  for (const k in window.SEED || {}) if (!S.gone.includes(k) && (!S.docs[k] || (S.docs[k].updated || 0) < window.SEED[k].updated)) S.docs[k] = window.SEED[k];
  const subs = [];
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  const emit = () => subs.forEach(f => f());
  const snap = k => ({ id: k.split('/')[1], exists: k in S.docs, data: () => S.docs[k], metadata: { fromCache: false } });
  const db = {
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
  window.claude = { use: async n => n === 'db' ? db : null };
  /* sauvegarde : passer les scores d'un téléphone à l'autre */
  addEventListener('DOMContentLoaded', () => {
    const box = document.createElement('div');
    box.className = 'w'; box.style.marginTop = '24px';
    box.innerHTML = '<p class="m" style="margin:0 4px 10px">Les scores sont gardés sur cet appareil. Exporte-les pour les passer à un autre.</p><div class="row"><button id="bk-out">Exporter</button><button id="bk-in">Importer</button><input id="bk-file" type="file" accept=".json,application/json" hidden></div><p class="m" id="bk-msg" role="status" style="margin:8px 4px"></p>';
    document.getElementById('app').after(box);
    const msg = t => box.querySelector('#bk-msg').textContent = t, file = box.querySelector('#bk-file');
    box.querySelector('#bk-out').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S.docs)], { type: 'application/json' }));
      a.download = 'scores-theroudus.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    box.querySelector('#bk-in').onclick = () => file.click();
    file.onchange = async () => {
      try {
        const d = JSON.parse(await file.files[0].text()); let n = 0;
        for (const k in d) if (/^(players|games|tables)\/[\w.-]+$/.test(k) && d[k] && typeof d[k] === 'object' && (!S.docs[k] || (S.docs[k].updated || 0) < (d[k].updated || 0))) { S.docs[k] = d[k]; S.gone = S.gone.filter(x => x !== k); n++ }
        save(); emit(); msg(n ? n + ' éléments importés.' : 'Rien de nouveau dans ce fichier.');
      } catch { msg('Ce fichier n’est pas une sauvegarde valide.') }
      file.value = '';
    };
  });
})();
