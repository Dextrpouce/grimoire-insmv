// Sauvegarde en ligne via Firebase (offre gratuite « Spark », sans carte bancaire).
// Chaque personnage est un document : users/{uid}/insmv/{id}
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';
let fb = null, app = null, auth = null, db = null, readyPromise = null;

export const isConfigured = (config) => !!(config && config.apiKey && config.projectId);

export function init(config) {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-firestore.js`),
    ]);
    fb = { ...appMod, ...authMod, ...fsMod };
    app = fb.initializeApp(config, 'insmv');
    auth = fb.getAuth(app);
    db = fb.getFirestore(app);
    await new Promise((resolve) => { const off = fb.onAuthStateChanged(auth, () => { off(); resolve(); }); });
  })().catch((e) => { readyPromise = null; throw e; });
  return readyPromise;
}
export const user = () => auth?.currentUser || null;
// L'interface fournit une fenêtre de connexion (Google ou e-mail) qui se résout une fois connecté
// et échoue avec le code « auth/popup-closed-by-user » si on la ferme.
let loginUI = null;
export const setLoginUI = (fn) => { loginUI = fn; };
export async function signIn() { if (loginUI) return loginUI(); return signInGoogle(); }
export async function signInGoogle() {
  const provider = new fb.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await fb.signInWithPopup(auth, provider);
}
export async function signInEmail(email, password) {
  await fb.signInWithEmailAndPassword(auth, email.trim(), password);
}
export async function signUpEmail(email, password, name) {
  const cred = await fb.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name && name.trim()) await fb.updateProfile(cred.user, { displayName: name.trim() });
}
export async function resetPassword(email) {
  auth.languageCode = 'fr';
  await fb.sendPasswordResetEmail(auth, email.trim());
}
export async function signOut() { if (auth) await fb.signOut(auth); }
function col() {
  const u = user();
  if (!u) throw Object.assign(new Error('Non connecté'), { auth: true });
  return fb.collection(db, 'users', u.uid, 'insmv');
}
export async function pull() {
  const snap = await fb.getDocs(col());
  const characters = {}, deleted = {};
  snap.forEach((d) => {
    const v = d.data();
    if (v.deleted) deleted[d.id] = v.updatedAt || 0;
    else if (v.json) characters[d.id] = JSON.parse(v.json);
  });
  return { characters, deleted };
}
// ----- Table de jeu (module MJ) : groups/{code} -----
// Même collection et mêmes champs que les groupes du Grimoire WFRP (les règles Firestore existantes s'appliquent).
// json = { kind: 'insmv', gm: { uid, name }, chars: { [idPerso]: { owner, player, json, updatedAt } },
//          crea: { types, sup, mot } } — règles de création : types et supérieurs autorisés (null = tous), mot aux joueurs
const tableDoc = (id) => fb.doc(db, 'groups', id);
const me = () => { const u = user(); if (!u) throw Object.assign(new Error('Non connecté'), { auth: true }); return u; };
const meName = (u) => u.displayName || u.email || 'Joueur';

export async function createTable(id, name) {
  const u = me();
  const state = { kind: 'insmv', gm: { uid: u.uid, name: meName(u) }, chars: {} };
  await fb.setDoc(tableDoc(id), {
    name, members: [u.uid], memberNames: { [u.uid]: meName(u) },
    json: JSON.stringify(state), updatedAt: Date.now(), createdAt: Date.now(),
  });
}
// Ce qu'un joueur doit savoir de la table : son nom et les règles de création fixées par le MJ (json.crea)
const infoOf = (d, st) => ({ name: d.name, crea: st.crea || null });
export async function tableInfo(id) {
  me();
  const snap = await fb.getDoc(tableDoc(id));
  if (!snap.exists()) throw new Error('Table introuvable');
  return infoOf(snap.data(), JSON.parse(snap.data().json || '{}'));
}
// asGm : ouverture côté maître de jeu, réservée au compte qui a créé la table. Renvoie { name, crea }
export async function joinTable(id, { asGm = false } = {}) {
  const u = me();
  return fb.runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDoc(id));
    if (!snap.exists()) throw new Error('Code de table inconnu');
    const d = snap.data();
    const st = JSON.parse(d.json || '{}');
    if (st.kind !== 'insmv') throw new Error('Ce code n\'est pas une table INS/MV');
    if (asGm && st.gm?.uid !== u.uid) throw new Error('Seul le compte qui a créé cette table peut l\'ouvrir en maître de jeu');
    if (!d.members.includes(u.uid)) {
      tx.update(tableDoc(id), { members: [...d.members, u.uid], memberNames: { ...d.memberNames, [u.uid]: meName(u) } });
    }
    return infoOf(d, st);
  });
}
// fn(state, uid, nom) modifie l'état ; renvoie false pour ne rien écrire
export async function updateTable(id, fn) {
  const u = me();
  return fb.runTransaction(db, async (tx) => {
    const snap = await tx.get(tableDoc(id));
    if (!snap.exists()) throw new Error('Table introuvable');
    const st = JSON.parse(snap.data().json || '{}');
    if (fn(st, u.uid, meName(u)) === false) return false;
    tx.update(tableDoc(id), { json: JSON.stringify(st), updatedAt: Date.now() });
    return true;
  });
}
// ----- Registre du MJ (PA de chaque personnage) : users/{uid du MJ}/insmv/mj-{table} -----
// Dans l'espace privé du compte : les joueurs ne peuvent pas le lire. Pas de champ « json » : pull() l'ignore.
const regDoc = (tid) => fb.doc(col(), 'mj-' + tid);
const regOf = (snap) => (snap.exists() ? JSON.parse(snap.data().reg || '{}') : {});
// fn(state, reg) modifie la table et le registre, enregistrés ensemble ou pas du tout. Réservé au MJ de la table
export async function admTx(tid, fn) {
  const u = me();
  return fb.runTransaction(db, async (tx) => {
    const [a, b] = [await tx.get(tableDoc(tid)), await tx.get(regDoc(tid))];
    if (!a.exists()) throw new Error('Table introuvable');
    const st = JSON.parse(a.data().json || '{}'); const reg = regOf(b);
    if (st.gm?.uid !== u.uid) throw new Error('Seul le MJ de la table tient l’administration');
    const res = fn(st, reg);
    const json = JSON.stringify(st);
    if (json !== a.data().json) tx.update(tableDoc(tid), { json, updatedAt: Date.now() });
    tx.set(regDoc(tid), { mj: true, reg: JSON.stringify(reg), updatedAt: Date.now() });
    return res;
  });
}
export function watchReg(tid, onData, onError) {
  return fb.onSnapshot(regDoc(tid), (snap) => onData(regOf(snap)), (e) => onError?.(e));
}
// Tables INS/MV dont je suis membre : retrouvées sur tous mes appareils, sans ressaisir de code
export async function myTables() {
  const u = me();
  const snap = await fb.getDocs(fb.query(fb.collection(db, 'groups'), fb.where('members', 'array-contains', u.uid)));
  const out = [];
  snap.forEach((d) => {
    try { const st = JSON.parse(d.data().json || '{}'); if (st.kind === 'insmv') out.push({ id: d.id, name: d.data().name || d.id, gm: st.gm?.uid === u.uid }); } catch { /* document illisible */ }
  });
  return out;
}
export function watchTable(id, onData, onError) {
  return fb.onSnapshot(tableDoc(id), (snap) => {
    if (!snap.exists()) { onError?.(new Error('Table introuvable')); return; }
    const d = snap.data();
    onData({ id, name: d.name, members: d.memberNames || {}, state: JSON.parse(d.json || '{}'), updatedAt: d.updatedAt || 0 });
  }, (e) => onError?.(e));
}

// ----- Documents montrés aux joueurs (lettre, photo, plan) : groups/{table}/docs/{id} -----
// Lisibles seulement par le MJ (gm) et les comptes destinataires (to) : voir la règle Firestore du README.
// (Pas dans groups/{table}/media : la règle des images du journal Dragonbane l'ouvre à tous les membres.)
const docsCol = (tid) => fb.collection(db, 'groups', tid, 'docs');
export async function shareDoc(tid, id, d) {
  const u = me();
  await fb.setDoc(fb.doc(docsCol(tid), id), { kind: 'insmv-doc', gm: u.uid, to: d.to, title: d.title || '', text: d.text || '', img: d.img, at: d.at || Date.now(), sid: d.sid || '', sn: d.sn || 0 });
}
export async function unshareDoc(tid, id) { me(); await fb.deleteDoc(fb.doc(docsCol(tid), id)); }
// Documents reçus par le compte connecté, en direct
export function watchMyDocs(tid, onData, onError) {
  const u = me();
  return fb.onSnapshot(fb.query(docsCol(tid), fb.where('to', 'array-contains', u.uid)), (snap) => {
    const out = []; snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
    onData(out.sort((a, b) => (b.at || 0) - (a.at || 0)));
  }, (e) => onError?.(e));
}

export async function push(characters, deleted, since) {
  const c = col();
  const batch = fb.writeBatch(db);
  let n = 0;
  for (const ch of Object.values(characters)) {
    if ((ch.updatedAt || 0) <= since) continue;
    batch.set(fb.doc(c, ch.id), { json: JSON.stringify(ch), name: ch.nom || '', updatedAt: ch.updatedAt || Date.now(), deleted: false });
    n++;
  }
  for (const [id, ts] of Object.entries(deleted)) {
    if (ts <= since) continue;
    batch.set(fb.doc(c, id), { deleted: true, updatedAt: ts });
    n++;
  }
  if (n) await batch.commit();
  return n;
}
