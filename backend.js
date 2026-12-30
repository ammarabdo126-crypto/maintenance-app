// Firebase backend: login, shared data, photos, printing
(() => {
  const V = 'https://www.gstatic.com/firebasejs/10.12.5/';
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=#';
  const cache = new Map();
  let fs, au, store, auth;
  let ready;
  const started = new Promise(r => (ready = r));

  async function getPhoto(id) {
    if (!cache.has(id)) {
      cache.set(id, started.then(() => fs.getDoc(fs.doc(store, 'photos', id)))
        .then(d => { if (!d.exists()) throw new Error('missing'); return d.data().data; })
        .catch(e => { cache.delete(id); throw e; }));
    }
    return cache.get(id);
  }
  window.backend = {
    token: () => auth.currentUser.getIdToken(),
    email: () => (auth?.currentUser?.email || '').toLowerCase(),
    signOut: async () => { await au.signOut(auth); location.reload(); },
    pic: id => BLANK + encodeURIComponent(id),
    resolve: async src => src.startsWith(BLANK) ? getPhoto(decodeURIComponent(src.slice(BLANK.length))) : src
  };
  const fill = () => document.querySelectorAll('img[src^="' + BLANK + '"]').forEach(async img => {
    const src = img.getAttribute('src');
    try { const data = await window.backend.resolve(src); if (img.getAttribute('src') === src) img.src = data; } catch (e) {}
  });

  // wait briefly for the server; offline writes stay queued and sync later
  const soon = p => Promise.race([p, new Promise(r => setTimeout(r, 2500))]);

  const db = {
    doc: path => ({
      set: d => soon(fs.setDoc(fs.doc(store, path), d)),
      update: d => soon(fs.setDoc(fs.doc(store, path), d, { merge: true })),
      delete: () => soon(fs.deleteDoc(fs.doc(store, path)))
    }),
    collection: name => ({
      onSnapshot: (next, err) => fs.onSnapshot(fs.collection(store, name), { includeMetadataChanges: true }, next, err)
    })
  };
  const assets = {
    upload: async blob => {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
      const ref = fs.doc(fs.collection(store, 'photos'));
      await soon(fs.setDoc(ref, { data, at: Date.now() }));
      cache.set(ref.id, Promise.resolve(data));
      return { id: ref.id };
    },
    delete: id => soon(fs.deleteDoc(fs.doc(store, 'photos', id)))
  };
  const downloads = {
    save: async ({ data }) => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;inset:0;z-index:20;background:#fff;display:flex;flex-direction:column';
      const close = document.createElement('button');
      close.textContent = 'رجوع للبرنامج';
      close.style.cssText = 'padding:12px;background:#17222d;color:#fff;border:0';
      close.onclick = () => box.remove();
      const frame = document.createElement('iframe');
      frame.style.cssText = 'flex:1;border:0;width:100%';
      frame.srcdoc = data;
      box.append(close, frame);
      document.body.append(box);
    }
  };
  const user = { id: async () => auth.currentUser.uid };

  window.claude = { use: async name => { await started; return { db, assets, downloads, user }[name]; } };

  function loginScreen() {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:30;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto';
    el.innerHTML = '<form class="login"><img src="logo.png" alt="العاصمة" style="width:100%;height:auto;background:#fff;border-radius:12px"><div class="m">إدارة مركز الصيانة - سجّل دخولك</div><input type="email" placeholder="الإيميل" autocomplete="username" required><input type="password" placeholder="الباسورد" autocomplete="current-password" required><button class="p">دخول</button><div class="bad" role="alert"></div></form>';
    el.firstChild.onsubmit = async e => {
      e.preventDefault();
      const [mail, pass] = el.querySelectorAll('input');
      try { await au.signInWithEmailAndPassword(auth, mail.value.trim(), pass.value); }
      catch (x) { el.querySelector('.bad').textContent = 'الإيميل أو الباسورد غلط، أو مفيش نت.'; }
    };
    document.body.append(el);
    return el;
  }

  async function init() {
    new MutationObserver(fill).observe(document.body, { childList: true, subtree: true });
    const cfg = window.FIREBASE_CONFIG;
    const status = document.getElementById('status');
    if (!cfg || cfg.apiKey === 'PUT_HERE') { document.body.classList.add('in'); status.textContent = 'لسه بيانات Firebase ماتحطتش في ملف firebase-config.js'; return; }
    try {
      const [app, a, f] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
      au = a; fs = f;
      const fb = app.initializeApp(cfg);
      auth = au.getAuth(fb);
      store = fs.initializeFirestore(fb, { ignoreUndefinedProperties: true, localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      let screen;
      au.onAuthStateChanged(auth, u => {
        if (u) { screen?.remove(); document.body.classList.add('in'); ready(); }
        else if (!screen || !screen.isConnected) screen = loginScreen();
      });
    } catch (e) { document.body.classList.add('in'); status.textContent = 'تعذر الاتصال. تأكد من الإنترنت وافتح البرنامج تاني.'; }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
