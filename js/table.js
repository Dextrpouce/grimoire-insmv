// Table de jeu : les joueurs partagent leur fiche, le maître de jeu la consulte en direct.
import * as cloud from './cloud.js';
import { store } from './store.js';

const KEY = 'insmv.tables';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const data = Object.assign({ mine: {}, joined: {}, notes: {}, open: null }, load());
const persist = () => localStorage.setItem(KEY, JSON.stringify(data));
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());
const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const cleanCode = (s) => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
export const errText = (e) => (e?.code === 'permission-denied' ? 'Accès refusé par Firebase'
  : e?.code === 'resource-exhausted' ? 'Limite gratuite de Firebase atteinte pour aujourd’hui'
  : e?.code === 'unavailable' || !navigator.onLine ? 'Hors ligne'
  : e?.code === 'auth/popup-closed-by-user' ? 'Connexion annulée'
  : e?.message || 'Erreur');

// Tables rejointes en joueur, même sans personnage : { name, crea } (règles de création du MJ, copie locale)
const remember = (id, { name, crea }) => { data.joined[id] = { name, crea: crea || null }; persist(); };

let cur = null;      // table suivie par le MJ : { id, name, members, state, updatedAt }
let curError = '';
let stop = null;
let reg = null, stopReg = null; // registre des PA de la table ouverte (adm.js), dans l'espace privé du MJ
const timers = {};

export const table = {
  onChange(fn) { listeners.add(fn); },
  get mine() { return Object.entries(data.mine).map(([id, t]) => ({ id, ...t })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); },
  get current() { return cur; },
  get error() { return curError; },
  get uid() { return cloud.user()?.uid || ''; },
  // Toutes mes tables, comme les groupes de Dragonbane : celles où je suis MJ, puis celles de mes personnages
  list() {
    const out = new Map();
    for (const [id, t] of Object.entries(data.mine)) out.set(id, { id, name: t.name, mj: true });
    for (const [id, t] of Object.entries(data.joined)) if (!out.has(id)) out.set(id, { id, name: t.name || id, mj: false });
    for (const c of store.list()) if (c.table && !out.has(c.table)) out.set(c.table, { id: c.table, name: c.tableName || c.table, mj: false });
    return [...out.values()].sort((a, b) => (b.mj - a.mj) || String(a.name).localeCompare(String(b.name), 'fr'));
  },
  // Retrouve mes tables de MJ enregistrées sur Firebase (créées depuis un autre appareil) ; renvoie le nombre ajouté
  async discover() {
    if (!store.configured || !cloud.user()) return 0;
    let n = 0;
    try {
      for (const t of await cloud.myTables()) {
        if (t.gm && !data.mine[t.id]) { data.mine[t.id] = { name: t.name, createdAt: Date.now() }; n++; }
        else if (data.mine[t.id] && data.mine[t.id].name !== t.name) data.mine[t.id].name = t.name;
      }
    } catch { /* hors ligne ou requête refusée : on garde la liste de l'appareil */ }
    if (n) { persist(); emit(); }
    return n;
  },

  // ================= Joueur =================
  // Rejoindre une table avec son code, avant même d'avoir un personnage
  async join(code) {
    const id = cleanCode(code);
    if (!id) throw new Error('Saisis le code de la table');
    await store.ensureUser();
    const info = await cloud.joinTable(id);
    remember(id, info);
    return { id, ...info };
  },
  leave(id) { delete data.joined[id]; persist(); emit(); },
  // Règles de création de la table : { types, sup, mot } ou null (tout est permis)
  crea(id) { return (cur?.id === id ? cur.state?.crea : data.joined[id]?.crea) || null; },
  // Relit les règles en ligne (le MJ a pu les changer) ; hors ligne, on garde la dernière copie
  async refreshCrea(id) {
    try { if (await store.connectedUser()) remember(id, await cloud.tableInfo(id)); } catch { /* hors ligne */ }
    return this.crea(id);
  },
  async share(c, code) {
    const id = cleanCode(code);
    if (!id) throw new Error('Code vide');
    await store.ensureUser();
    const info = await cloud.joinTable(id); const { name } = info;
    remember(id, info);
    c.table = id; c.tableName = name;
    await this.push(c);
    return name;
  },
  async push(c) {
    if (!c.table) return;
    await store.ensureUser();
    const snapshot = JSON.parse(JSON.stringify(c));
    if (c.notesPrivees) snapshot.notes = '';
    delete snapshot.jrnl; delete snapshot.jImportHide; // journal personnel : le MJ voit celui de la table
    delete snapshot.portrait; // le document de la table regroupe toutes les fiches (1 Mo au plus) : seule la vignette part
    let crea = null;
    await cloud.updateTable(c.table, (st, uid, name) => {
      crea = st.crea || null;
      st.chars ||= {};
      const prev = st.chars[c.id];
      if (prev && prev.owner !== uid) return false;
      st.chars[c.id] = { owner: uid, player: name, json: JSON.stringify(snapshot), updatedAt: Date.now() };
    });
    remember(c.table, { name: c.tableName, crea });
    c.tableSent = Date.now(); c.tableErr = '';
  },
  // Envoi différé après une modification (regroupe les changements rapprochés)
  schedule(c, after) {
    if (!c?.table || !store.configured) return;
    clearTimeout(timers[c.id]);
    timers[c.id] = setTimeout(async () => {
      try { await this.push(c); } catch (e) { c.tableErr = errText(e); }
      after?.();
    }, 8000);
  },
  async unshare(c) {
    const id = c.table;
    if (c.adm) c.adm.on = false; // plus de MJ : retour au mode PA habituel
    delete c.table; delete c.tableName; delete c.tableSent; delete c.tableErr;
    if (!id) return;
    try {
      await store.ensureUser();
      await cloud.updateTable(id, (st, uid) => {
        if (!st.chars?.[c.id] || st.chars[c.id].owner !== uid) return false;
        delete st.chars[c.id];
      });
    } catch (e) { /* hors ligne : la fiche restera visible chez le MJ jusqu'au prochain partage */ }
  },

  // ================= Maître de jeu =================
  async create(name) {
    await store.ensureUser();
    const id = newCode();
    await cloud.createTable(id, name);
    data.mine[id] = { name, createdAt: Date.now() }; persist();
    this.open(id);
    return id;
  },
  // Retrouver une de ses tables (autre appareil) avec son code
  async add(code) {
    const id = cleanCode(code);
    await store.ensureUser();
    const { name } = await cloud.joinTable(id, { asGm: true });
    data.mine[id] = { name, createdAt: Date.now() }; persist();
    this.open(id);
    return name;
  },
  forget(id) { delete data.mine[id]; delete data.joined[id]; delete data.notes[id]; if (data.open === id) this.close(); persist(); emit(); },
  async open(id) {
    stop?.(); stop = null; cur = null; curError = ''; stopReg?.(); stopReg = null; reg = null;
    data.open = id; persist(); emit();
    try {
      await store.ensureUser();
      stop = cloud.watchTable(id, (t) => { cur = t; curError = ''; if (data.mine[id] && data.mine[id].name !== t.name) { data.mine[id].name = t.name; persist(); } emit(); },
        (e) => { curError = errText(e); emit(); });
      stopReg = cloud.watchReg(id, (r) => { reg = r; emit(); }, (e) => { curError = errText(e); emit(); });
    } catch (e) { curError = errText(e); emit(); }
  },
  close() { stop?.(); stop = null; cur = null; stopReg?.(); stopReg = null; reg = null; data.open = null; persist(); emit(); },
  get openId() { return data.open; },
  characters() {
    const chars = cur?.state?.chars || {};
    return Object.entries(chars).map(([id, x]) => {
      let c = null;
      try { c = JSON.parse(x.json); } catch { /* fiche illisible */ }
      return c ? { id, player: x.player, owner: x.owner, updatedAt: x.updatedAt, c } : null;
    }).filter(Boolean).sort((a, b) => (a.c.nom || '').localeCompare(b.c.nom || '', 'fr'));
  },
  // Administration : registre des PA (null tant qu'il n'est pas chargé) et opérations du MJ
  get reg() { return reg; },
  adm(fn) { return cloud.admTx(cur.id, fn); },
  // Règles de création de la table ouverte, partagées avec les joueurs (réservé au MJ)
  async setCrea(crea) {
    const ok = await cloud.updateTable(cur.id, (st, uid) => {
      if (st.gm?.uid !== uid) return false;
      if (crea) st.crea = crea; else delete st.crea;
    });
    if (!ok) throw new Error('Seul le MJ de la table peut changer ces règles');
  },
  async kick(charId) {
    await cloud.updateTable(cur.id, (st, uid) => {
      if (st.gm?.uid !== uid || !st.chars?.[charId]) return false;
      delete st.chars[charId];
    });
  },
  // Camp joué à la table ouverte (réglé par le MJ, gardé sur cet appareil) : demon, ange, tiers, tous ; '' = pas réglé
  camp() { return data.mine[data.open]?.camp || ''; },
  setCamp(v) { if (!data.mine[data.open]) return; data.mine[data.open].camp = v; persist(); emit(); },
  note(charId) { return data.notes[data.open]?.[charId] || ''; },
  setNote(charId, txt) { (data.notes[data.open] ||= {})[charId] = txt; persist(); },
  // Notes du MJ sur le journal de campagne (k : s session, n PNJ, l lieu) : sur cet appareil, jamais envoyées
  jNote(k, id) { return data.notes[data.open]?.[`j:${k}:${id}`] || ''; },
  setJNote(k, id, txt) { const n = (data.notes[data.open] ||= {}); const key = `j:${k}:${id}`; if (txt) n[key] = txt; else delete n[key]; persist(); },
  // Pour les tests et la démonstration hors ligne
  _mock(t) { cur = t; data.open = t.id; emit(); },
};
