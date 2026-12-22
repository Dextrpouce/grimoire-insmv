// Messagerie avec la hiérarchie : on écrit aux services d'un supérieur, jamais à lui directement.
// Base : « Faire passer des informations » (livre de base, p. 92-93). Règles maison : les trois traitements et la relance.
// st.adm.dos = { [perso]: [{ id, n, sup, objet, trait, day, close }] } : dossiers ; trait = clé de TRAIT
// st.adm.chat = { [perso]: [{ id, from: 'pj' | 'mj', who, txt, day, at, sign, rel }] } : who = 'contact' ou l'id d'un dossier
//   (avant la v101 : le nom d'un supérieur ; ces échanges s'affichent comme un dossier « Anciens échanges »).
//   sign : le supérieur écrit en personne ; rel : relance du joueur.
// Le sort d'un message (perdu, délai, fuites) est secret : il reste dans le registre du MJ,
// reg.msg = { [message]: { ok, mr, due, delai, fuites: [{ k, sup }], done, le (jour de la décision) } }, et reg.vu = { [perso]: { [who]: dernier message lu } }.
import * as R from './rules.js';
import { SUPERIEURS } from './data/superieurs.js';
import { SUP_HIER } from './data/hierarchie.js';
import { addDays, addMonths } from './adm.js';

export const MAX = 60; // messages gardés par personnage : toutes les fiches de la table tiennent dans un seul document
export const LEN = 600;
export const RELANCE = 7; // jours sans réponse avant de pouvoir relancer
// Traitements : colonnes, seuil de fuite sur d66 (le même pour un allié et pour un ennemi du destinataire)
export const TRAIT = {
  ordinaire: { n: 'Ordinaire', mod: 0, fuite: 14, d: 'Délai habituel, discrétion habituelle.' },
  urgent: { n: 'Urgent', mod: 2, fuite: 22, d: 'Plus rapide et plus sûr d’arriver, mais il passe par plus de bureaux : plus d’indiscrétions.' },
  confidentiel: { n: 'Confidentiel', mod: -2, fuite: 12, d: 'Peu de mains le touchent : moins d’indiscrétions, mais il est plus lent et se perd plus facilement.' },
};
export const OBJETS = ['Signaler une information', 'Demander des moyens', 'Signaler un collègue', 'Contester une décision', 'Autre demande'];
export const OBJETS_MJ = ['Note de service', 'Convocation', 'Demande d’explications', 'Rappel à l’ordre', 'Autre courrier'];
export const FUITE = ['un allié du destinataire', 'un ennemi du destinataire, dans son camp', 'l’autre camp'];
export const service = (sup) => `Services ${/^[aeiouy]/i.test(sup) ? 'd’' : 'de '}${sup}`;
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const campOf = (c) => R.TYPES[c.type]?.camp;

// Difficulté du livre par le contact ; un courrier vers l'autre camp n'existe que si ses services ont écrit les premiers
export const difOf = (c, sup) => (sup.camp === campOf(c) || c.couverture || c.superieur === 'Mathias' ? 'difficile' : 'incroyable');
export const needsTest = (m) => m.from === 'pj' && m.who !== 'contact';

export const paMod = (pa) => (pa < -10 ? -4 : pa <= 0 ? -2 : pa <= 10 ? -1 : pa <= 20 ? 0 : pa <= 30 ? 2 : 4);
// o : { trait, dif, info (-4, 0, 2), dom, jeu, pa, infl: [{ n, s: 1 | -1 }] }
export function test(c, sup, o) {
  const com = SUP_HIER[sup]?.com ?? 0; const g = +c.grade || 0; const dif = R.DIFFICULTES.find((d) => d.k === o.dif);
  const parts = [[dif.n, dif.s || 0], [`Traitement ${TRAIT[o.trait].n.toLowerCase()}`, TRAIT[o.trait].mod],
    [o.info < 0 ? 'Information triviale' : 'Information capitale', o.info || 0], ['Domaine du supérieur', o.dom ? 2 : 0], ['Grand Jeu', o.jeu ? 2 : 0],
    [`Grade ${g}`, g], ['Points d’administration', paMod(o.pa)], ...(o.infl || []).map((x) => [`${x.n} ${x.s > 0 ? 'accélère' : 'bloque'}`, x.s * (SUP_HIER[x.n]?.com ?? 0)])].filter((x) => x[1]);
  return { com, parts, ...R.seuilStandard(2 * com, parts.reduce((a, x) => a + x[1], 0)) };
}
const UN = [['mois', (d, n) => addMonths(d, n)], ['semaine', (d, n) => addDays(d, 7 * n)], ['jour', (d, n) => addDays(d, n)], ['heure', (d) => d]];
export function arrival(mr, day, n = R.d6()) {
  const [u, f] = UN[mr <= 3 ? 0 : mr <= 6 ? 1 : mr <= 9 ? 2 : 3];
  return { due: f(day, n), delai: `${n} ${u}${n > 1 && u !== 'mois' ? 's' : ''}` };
}
// Un jet pour un allié du destinataire, un autre pour un ennemi de son camp
export function leaks(trait, sup, own, d66 = () => R.d6() * 10 + R.d6()) {
  const camp = R.supByName(sup).camp;
  const l = SUPERIEURS.filter((s) => s.camp === camp && !['dudule', 'maison'].includes(s.src) && s.n !== sup && s.n !== own);
  return [0, 1].filter(() => d66() <= TRAIT[trait].fuite).map((k) => ({ k, sup: l[Math.floor(Math.random() * l.length)].n }));
}
export function transmit(c, sup, o, day) {
  const t = test(c, sup, o);
  const res = R.resolve(R.rollD666(), { seuil: t.seuil, mrLevel: R.lvlInt(t.eff), camp: campOf(c) });
  return { ok: !!res.ok, dice: res.dice, mr: res.mr ?? null, ...(res.ok ? arrival(res.mr, day) : { due: null, delai: '' }), fuites: leaks(o.trait, sup, c.superieur) };
}

// ---- Fils de discussion et dossiers ----
export const chat = (st, id) => st?.adm?.chat?.[id] || [];
export const thread = (st, id, who) => chat(st, id).filter((m) => m.who === who);
// Du plus récemment actif au plus ancien, les dossiers clos à la fin
export function dossiers(st, id) {
  const l = st?.adm?.dos?.[id] || []; const all = chat(st, id);
  const old = [...new Set(all.map((m) => m.who))].filter((w) => w !== 'contact' && !l.some((d) => d.id === w) && R.supByName(w))
    .map((w) => ({ id: w, n: '', sup: w, objet: 'Anciens échanges', trait: 'ordinaire', day: all.find((m) => m.who === w).day }));
  const at = (d) => all.findLast((m) => m.who === d.id)?.at || 0;
  return [...l, ...old].sort((a, b) => !!a.close - !!b.close || at(b) - at(a));
}
export const dossier = (st, id, did) => dossiers(st, id).find((d) => d.id === did) || null;
// Ce que voit le joueur. Un message perdu, en route ou pas encore traité donne le même statut
export function statut(d, l) {
  if (d.close) return 'clos';
  if (l.at(-1)?.from !== 'mj') return 'cours';
  return l.some((m) => m.from === 'pj') ? 'reponse' : 'recu';
}
export const STATUT = { cours: 'En cours d’instruction', reponse: 'Réponse reçue', recu: 'Courrier reçu', clos: 'Clos' };
export const relanceLe = (l) => (l.at(-1)?.from === 'pj' ? addDays(l.at(-1).day, RELANCE) : null);
// Messages de l'autre (from) arrivés depuis le dernier lu
export function unread(st, id, who, from, vu) {
  const l = thread(st, id, who).filter((m) => m.from === from);
  return l.slice(l.findIndex((m) => m.id === vu?.[who]) + 1);
}
export const lastId = (st, id, who, from) => thread(st, id, who).filter((m) => m.from === from).at(-1)?.id || null;

export function add(st, id, m) {
  if (!st.adm?.on) throw new Error('Le MJ a désactivé l’administration');
  const txt = String(m.txt || '').trim().slice(0, LEN); if (!txt) throw new Error('Message vide');
  const l = [...chat(st, id), { id: uid(), from: m.from, who: m.who, txt, ...(m.sign ? { sign: true } : {}), ...(m.rel ? { rel: true } : {}), day: st.adm.day, at: Date.now() }];
  // Trop de messages : d'abord ceux des dossiers clos, puis du contact, puis les plus anciens
  const clos = new Set((st.adm.dos?.[id] || []).filter((d) => d.close && d.id !== m.who).map((d) => d.id));
  while (l.length > MAX) {
    let i = l.findIndex((x) => clos.has(x.who)); if (i < 0) i = l.slice(0, -1).findIndex((x) => x.who === 'contact');
    l.splice(Math.max(0, i), 1);
  }
  (st.adm.chat ||= {})[id] = l;
  if (st.adm.dos?.[id]) st.adm.dos[id] = st.adm.dos[id].filter((d) => l.some((x) => x.who === d.id));
}
// Fiche enregistrée d'un dossier (créée au besoin pour d'anciens échanges)
function rec(st, id, did) {
  const l = ((st.adm.dos ||= {})[id] ||= []); let d = l.find((x) => x.id === did);
  if (!d) { d = dossier(st, id, did); if (!d) throw new Error('Dossier introuvable'); l.push(d); }
  return d;
}
function creer(st, id, x) {
  if (!st.adm?.on) throw new Error('Le MJ a désactivé l’administration');
  if (!R.supByName(x.sup)) throw new Error('Choisis un service');
  st.adm.dosNo = (st.adm.dosNo || 0) + 1;
  const n = `${x.sup.normalize('NFD').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase()}-${st.adm.day.slice(0, 4)}-${String(st.adm.dosNo).padStart(3, '0')}`;
  ((st.adm.dos ||= {})[id] ||= []).push({ id: x.id, n, sup: x.sup, objet: x.objet, trait: TRAIT[x.trait] ? x.trait : 'ordinaire', day: st.adm.day });
}

// ---- Opérations du joueur (document de la table seulement) ----
export function deposer(st, id, x) { creer(st, id, x); add(st, id, { from: 'pj', who: x.id, txt: x.txt }); }
export function repondre(st, id, did, txt) {
  if (statut(rec(st, id, did), thread(st, id, did)) === 'cours') throw new Error('Ce dossier est déjà en cours d’instruction');
  if (rec(st, id, did).close) throw new Error('Ce dossier est clos');
  add(st, id, { from: 'pj', who: did, txt });
}
export function relancer(st, id, did) {
  const le = relanceLe(thread(st, id, did));
  if (rec(st, id, did).close || !le || le > st.adm.day) throw new Error('Relance impossible pour l’instant');
  add(st, id, { from: 'pj', who: did, txt: 'Relance : ce dossier est toujours sans réponse.', rel: true });
}
export function clore(st, id, did) { rec(st, id, did).close = true; }

// ---- MJ ----
// Où en est un message du joueur : libre, atraiter, route, arrive, perdu ou classe
export function etat(m, st, reg) {
  if (!needsTest(m)) return 'libre';
  const r = reg?.msg?.[m.id]; if (!r) return 'atraiter';
  if (!r.ok) return 'perdu';
  return r.done ? 'classe' : r.due <= st.adm.day ? 'arrive' : 'route';
}
// File d'un personnage : une ligne par fil, avec ce qui presse le plus. e : atraiter, arrive, contact ou route
export function file(st, reg, id) {
  const out = []; const n = unread(st, id, 'contact', 'pj', reg?.vu?.[id]);
  if (n.length) out.push({ who: 'contact', e: 'contact', m: n.at(-1) });
  for (const d of dossiers(st, id)) {
    if (d.close) continue;
    const l = thread(st, id, d.id).map((m) => ({ m, e: etat(m, st, reg) }));
    const x = ['atraiter', 'arrive', 'route'].map((e) => l.find((y) => y.e === e)).find(Boolean);
    if (x) out.push({ who: d.id, d, ...x, due: reg?.msg?.[x.m.id]?.due || '' });
  }
  return out;
}
export const attente = (st, reg, id) => file(st, reg, id).filter((x) => x.e !== 'route').length;

function prune(st, reg) {
  const ids = new Set(Object.values(st.adm.chat || {}).flat().map((m) => m.id));
  for (const id of Object.keys(reg.msg || {})) if (!ids.has(id)) delete reg.msg[id];
}
const mark = (st, reg, id, who) => { const l = lastId(st, id, who, 'pj'); if (l) ((reg.vu ||= {})[id] ||= {})[who] = l; };
export const seen = (id, who) => (st, reg) => mark(st, reg, id, who);
// Répondre règle tout ce qui restait en suspens dans le dossier, même sans lancer les dés
export const say = (ids, who, txt, { sign = false, close = false } = {}) => (st, reg) => {
  for (const id of ids) {
    for (const m of thread(st, id, who).filter(needsTest)) {
      const r = ((reg.msg ||= {})[m.id] ||= { ok: true, mr: null, due: st.adm.day, delai: '', fuites: [] });
      if (r.ok) r.done = true;
    }
    if (who !== 'contact') { const d = rec(st, id, who); if (close) d.close = true; else delete d.close; }
    add(st, id, { from: 'mj', who, txt, sign }); mark(st, reg, id, who);
  }
  prune(st, reg);
};
export const ouvrir = (id, x) => (st, reg) => { creer(st, id, x); say([id], x.id, x.txt, x)(st, reg); };
export const fermer = (id, did) => (st) => clore(st, id, did);
export const fate = (msgId, res) => (st, reg) => { (reg.msg ||= {})[msgId] = { ...res, le: st.adm.day }; prune(st, reg); };
export const classer = (msgId) => (st, reg) => { if (reg.msg?.[msgId]) reg.msg[msgId].done = true; };
