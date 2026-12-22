// Messagerie avec la hiérarchie (livre de base, « Faire passer des informations », p. 92-93).
// st.adm.chat = { [perso]: [{ id, from: 'pj' | 'mj', who, txt, via, day, at }] } : who = 'contact' ou le nom d'un supérieur.
// Le sort d'un message (perdu, délai, fuites) est secret : il reste dans le registre du MJ,
// reg.msg = { [message]: { ok, mr, due, delai, fuites: [{ k, sup }], done } }, et reg.vu = { [perso]: { [who]: dernier message lu } }.
import * as R from './rules.js';
import { SUPERIEURS } from './data/superieurs.js';
import { SUP_HIER } from './data/hierarchie.js';
import { addDays, addMonths } from './adm.js';

export const MAX = 40; // messages gardés par personnage : toutes les fiches de la table tiennent dans un seul document
export const LEN = 600;
// Moyens : difficulté, colonnes, seuils de fuite sur d66 (allié, ennemi du même camp, autre camp)
export const VIA = {
  contact: { n: 'Par mon contact', dif: 'difficile', mod: 0, fuite: [14, 14, 0] },
  invocation: { n: 'Lors d’une invocation réussie', dif: 'facile', mod: 0, fuite: [15, 12, 0] },
  telephone: { n: 'Par téléphone arabe', dif: 'tres', mod: 0, fuite: [22, 21, 16] },
  nd: { n: 'En téléphonant à Notre-Dame', dif: 'difficile', mod: 2, fuite: [13, 13, 11] },
  ndp: { n: 'En allant à Notre-Dame', dif: 'difficile', mod: 2, fuite: [13, 13, 0] },
};
export const FUITE = ['un allié du destinataire', 'un ennemi du destinataire, dans son camp', 'l’autre camp'];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const campOf = (c) => R.TYPES[c.type]?.camp;

// Moyens possibles vers ce supérieur : d'un camp à l'autre, seulement le téléphone arabe
export const vias = (camp, sup) => (sup.camp !== camp ? ['telephone'] : ['contact', 'invocation', 'telephone', ...(camp === 'ange' ? ['nd', 'ndp'] : [])]);
export function difOf(via, camp, own, sup) {
  if (sup.camp === camp) return VIA[via].dif;
  if ((own === 'Janus' && sup.n === 'Valefor') || (own === 'Valefor' && sup.n === 'Janus')) return 'tres';
  if (own === 'Mathias' || (camp === 'demon' && sup.n === 'Ange')) return 'difficile';
  return 'incroyable';
}
// Remis en mains propres à son propre supérieur, ou échange avec son contact : rien à tirer
export const needsTest = (m, c) => m.from === 'pj' && m.who !== 'contact' && !(m.via === 'invocation' && m.who === c.superieur);

export const paMod = (pa) => (pa < -10 ? -4 : pa <= 0 ? -2 : pa <= 10 ? -1 : pa <= 20 ? 0 : pa <= 30 ? 2 : 4);
// o : { via, dif, info (-4, 0, 2), dom, jeu, pa, infl: [{ n, s: 1 | -1 }] }
export function test(c, who, o) {
  const com = SUP_HIER[who]?.com ?? 0; const g = +c.grade || 0;
  const parts = [[R.DIFFICULTES.find((d) => d.k === o.dif).n, R.DIFFICULTES.find((d) => d.k === o.dif).s || 0],
    [VIA[o.via].n, VIA[o.via].mod], [o.info < 0 ? 'Information triviale' : 'Information capitale', o.info || 0], ['Domaine du supérieur', o.dom ? 2 : 0], ['Grand Jeu', o.jeu ? 2 : 0],
    [`Grade ${g}`, g], ['Points d’administration', paMod(o.pa)], ...(o.infl || []).map((x) => [`${x.n} ${x.s > 0 ? 'accélère' : 'bloque'}`, x.s * (SUP_HIER[x.n]?.com ?? 0)])].filter((x) => x[1]);
  return { com, parts, ...R.seuilStandard(2 * com, parts.reduce((a, x) => a + x[1], 0)) };
}
const UN = [['mois', (d, n) => addMonths(d, n)], ['semaine', (d, n) => addDays(d, 7 * n)], ['jour', (d, n) => addDays(d, n)], ['heure', (d) => d]];
export function arrival(mr, day, n = R.d6()) {
  const [u, f] = UN[mr <= 3 ? 0 : mr <= 6 ? 1 : mr <= 9 ? 2 : 3];
  return { due: f(day, n), delai: `${n} ${u}${n > 1 && u !== 'mois' ? 's' : ''}` };
}
// Chaque ligne de la table est tirée. rel : ce que le supérieur invoqué est pour le destinataire ('', 'allie', 'ennemi')
export function leaks(via, who, own, rel = '', d66 = () => R.d6() * 10 + R.d6()) {
  if (via === 'invocation' && rel === 'allie') return [];
  const to = R.supByName(who);
  const pick = (camp) => { const l = SUPERIEURS.filter((s) => s.camp === camp && !['dudule', 'maison'].includes(s.src) && s.n !== who && s.n !== own); return l[Math.floor(Math.random() * l.length)].n; };
  return VIA[via].fuite.map((th, k) => {
    if (via === 'invocation' && rel === 'ennemi' && k === 1) return { k, sup: own }; // il a reçu le message lui-même
    return th && d66() <= th ? { k, sup: pick(k === 2 ? (to.camp === 'ange' ? 'demon' : 'ange') : to.camp) } : null;
  }).filter(Boolean);
}
export function transmit(c, m, o, day) {
  const t = test(c, m.who, o);
  const res = R.resolve(R.rollD666(), { seuil: t.seuil, mrLevel: R.lvlInt(t.eff), camp: campOf(c) });
  return { ok: !!res.ok, dice: res.dice, mr: res.mr ?? null, ...(res.ok ? arrival(res.mr, day) : { due: null, delai: '' }), fuites: leaks(o.via, m.who, c.superieur, o.rel) };
}

// ---- Fils de discussion ----
export const chat = (st, id) => st?.adm?.chat?.[id] || [];
export const thread = (st, id, who) => chat(st, id).filter((m) => m.who === who);
export const whos = (st, id) => [...new Set(chat(st, id).map((m) => m.who))];
// Messages de l'autre (from) arrivés depuis le dernier lu
export function unread(st, id, who, from, vu) {
  const l = thread(st, id, who).filter((m) => m.from === from);
  return l.slice(l.findIndex((m) => m.id === vu?.[who]) + 1);
}
export const lastId = (st, id, who, from) => thread(st, id, who).filter((m) => m.from === from).at(-1)?.id || null;
export function add(st, id, m) {
  if (!st.adm?.on) throw new Error('Le MJ a désactivé l’administration');
  const txt = String(m.txt || '').trim().slice(0, LEN); if (!txt) throw new Error('Message vide');
  const all = (st.adm.chat ||= {});
  all[id] = [...(all[id] || []), { id: uid(), from: m.from, who: m.who, txt, ...(m.via ? { via: m.via } : {}), day: st.adm.day, at: Date.now() }].slice(-MAX);
}
// Où en est un message du joueur, pour le MJ : libre, atraiter, route, arrive, perdu ou classe
export function etat(m, c, st, reg) {
  if (!needsTest(m, c)) return 'libre';
  const r = reg?.msg?.[m.id]; if (!r) return 'atraiter';
  if (!r.ok) return 'perdu';
  return r.done ? 'classe' : r.due <= st.adm.day ? 'arrive' : 'route';
}
// Ce qui attend le MJ : à transmettre, arrivé sans réponse, ou pas encore lu
export const attente = (c, st, reg, who) => thread(st, c.id, who).filter((m) => ['atraiter', 'arrive'].includes(etat(m, c, st, reg))).length
  + unread(st, c.id, who, 'pj', reg?.vu?.[c.id]).filter((m) => !needsTest(m, c)).length;

// ---- Opérations du MJ (par ADM.run) ----
function prune(st, reg) {
  const ids = new Set(Object.values(st.adm.chat || {}).flat().map((m) => m.id));
  for (const id of Object.keys(reg.msg || {})) if (!ids.has(id)) delete reg.msg[id];
}
const mark = (st, reg, id, who) => { const l = lastId(st, id, who, 'pj'); if (l) ((reg.vu ||= {})[id] ||= {})[who] = l; };
export const seen = (id, who) => (st, reg) => mark(st, reg, id, who);
export const say = (ids, who, txt) => (st, reg) => {
  for (const id of ids) {
    for (const m of thread(st, id, who)) { const r = reg.msg?.[m.id]; if (r?.ok && r.due <= st.adm.day) r.done = true; }
    add(st, id, { from: 'mj', who, txt }); mark(st, reg, id, who);
  }
  prune(st, reg);
};
export const fate = (msgId, res) => (st, reg) => { (reg.msg ||= {})[msgId] = res; prune(st, reg); };
export const file = (msgId) => (st, reg) => { if (reg.msg?.[msgId]) reg.msg[msgId].done = true; };
