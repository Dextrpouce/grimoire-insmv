// Administration (livre de base, ch. 4 « La hiérarchie », p. 93-96) : PA tenus par le MJ, demandes des joueurs.
// Deux documents, toujours modifiés ensemble dans une transaction (cloud.admTx) :
//  - la table (lisible par ses membres) : st.adm = { on, day, req: { [id]: demande }, out: { [perso]: [messages] }, mod: { [perso]: colonnes d'invocation } }
//  - le registre du MJ (espace privé de son compte) : reg = { chars: { [perso]: { init, day0, pa, log: [{ day, n, label }] } }, dec: { [demande]: réponse prête } }
// Aucun total ni gain de PA ne doit entrer dans st.adm.
import * as R from './rules.js';
import * as RW from './recompenses.js';

export const DELAI = 7; // jours de traitement d'une demande
export const VERDICTS = [['catastrophe', 'Catastrophe', -3], ['echec', 'Échec', -1], ['passable', 'Passable', 1], ['bien', 'Bien', 2], ['tresbien', 'Très bien', 3]];
export const REQ = { demander: 'Demande de récompense', exiger: 'Récompense exigée', autre: 'Requête', choix: 'Récompense au choix', don: 'Récompense' };

export const SANCTIONS = ['Avertissement', 'Blâme', 'Mesure disciplinaire'];
export const leve = (k) => `${k} levé${k === 'Mesure disciplinaire' ? 'e' : ''}`;

// Personnages qui ont une hiérarchie : ni humains, ni renégats
export const admType = (c) => { const t = R.TYPES[c?.type]; return !!t?.sup && !t.renegat; };

// ---- Dates de la campagne (AAAA-MM-JJ) ----
const toD = (iso) => new Date(iso + 'T00:00:00Z');
const toISO = (d) => d.toISOString().slice(0, 10);
export const addDays = (iso, n) => { const d = toD(iso); d.setUTCDate(d.getUTCDate() + n); return toISO(d); };
export function addMonths(iso, n) {
  const d = toD(iso); const j = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(j, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return toISO(d);
}

// ---- Améliorations possibles, dans les limites du grade ----
export const CATS = [ // table des récompenses aléatoires (p. 94)
  ['11-13', 'pow-mental', 'Amélioration de pouvoir mental'], ['14-16', 'pow-physique', 'Amélioration de pouvoir physique'], ['21-23', 'pow-spirituel', 'Amélioration de pouvoir spirituel'],
  ['24-26', 'car-mental', 'Caractéristique mentale'], ['31-33', 'car-physique', 'Caractéristique physique'],
  ['34-35', 'couverture', 'Couverture ou ressource'], ['36', 'objet', 'Objet magique'],
  ['41-42', 'new-mental', 'Nouveau pouvoir mental'], ['43-44', 'new-physique', 'Nouveau pouvoir physique'], ['45-46', 'new-spirituel', 'Nouveau pouvoir spirituel'],
  ['51-54', 'pp', 'Point de Pouvoir'], ['55-56', 'servant', 'Servant'], ['61-65', 'tal', 'Talent principal'], ['66', 'choix', 'Grande générosité'],
];
export const LIBRES = { couverture: 'couverture', objet: 'arme', servant: 'servant' }; // choisies par le MJ dans recompenses.js (récompense proposée d'abord)
export const catName = (k) => (k === 'tal2' ? 'Talent secondaire ou exotique' : CATS.find((x) => x[1] === k)?.[2] || '');

// [{ id, cat, kind, …référence, label, cost }] ; cost : coût habituel (le double si la récompense est exigée)
export function candidates(c) {
  const out = [];
  const add = (cat, kind, key, cost, ref) => {
    const q = R.progQuote(c, kind, key);
    if (!q || q.capped) return;
    const label = R.applyBuy(JSON.parse(JSON.stringify(c)), kind, key, { cost: 1 }).label;
    out.push({ id: `${kind}|${ref.n ?? ref.key}${ref.label ? '|' + ref.label : ''}`, cat, kind, ...ref, name: label, cost });
  };
  for (const k of R.CARACS) add(['vo', 'pr', 'foi'].includes(k.k) ? 'car-mental' : 'car-physique', 'car', k.k, 2, { key: k.k });
  if (!R.typeOf(c).nopp) add('pp', 'pp', 'pp', 1, { key: 'pp' });
  for (const t of R.TALENTS) {
    if (t.kind === 'm' || t.kind === 'lang' || (!['p', 's'].includes(t.cat) && !c.tal[t.n])) continue;
    const cat = R.talentCat(c, t.n) === 'p' ? 'tal' : 'tal2';
    add(cat, 'tal', t.n, 1, { key: t.n });
    if (c.tal[t.n]?.spe) add(cat, 'spe', t.n, 1, { key: t.n });
  }
  c.multi.forEach((m, i) => add('tal2', 'multi', i, 1, { n: m.t, label: m.label || '' }));
  c.pouvoirs.forEach((p, i) => {
    const d = R.powerDef(p.n);
    if (d && !p.free && +p.r > 0 && !R.isInvariable(d)) add('pow-' + d.nat, 'pow', i, R.powerUnitCost(c, d), { n: p.n });
  });
  if (!R.typeOf(c).nopp) for (const d of R.POUVOIRS) {
    if (d.multi || d.a?.special != null || !R.powerAccessible(c, d) || c.pouvoirs.some((p) => p.n === d.n && !p.tal)) continue;
    const cost = R.powerUnitCost(c, d) * (d.a?.inv ? 1 : 2);
    if (cost > 0) out.push({ id: 'newpow|' + d.n, cat: 'new-' + d.nat, kind: 'newpow', n: d.n, name: `Nouveau pouvoir : ${d.n}`, cost });
  }
  return out;
}

const d6 = () => 1 + Math.floor(Math.random() * 6);
// Récompense aléatoire : relancée tant que rien n'est possible dans la catégorie (maximum du grade atteint)
export function rollReward(cands, roll = () => d6() * 10 + d6()) {
  for (let i = 0; i < 200; i++) {
    const d = roll();
    const cat = CATS.find(([r]) => { const [a, b] = r.split('-').map(Number); return d >= a && d <= (b || a); })[1];
    if (cat === 'choix' || LIBRES[cat]) return { d, cat, id: '' };
    const l = cands.filter((x) => x.cat === cat);
    if (l.length) return { d, cat, id: l[Math.floor(Math.random() * l.length)].id };
  }
  return { d: 34, cat: 'couverture', id: '' };
}
// Demander : acceptée si le total n'est pas négatif, sinon refusée quand le d6 est inférieur au nombre de points négatifs
export const askOk = (pa, d) => pa >= 0 || d >= -pa;
// Exiger : il faut au moins le double du coût habituel
export const demandOk = (pa, cost) => pa >= 2 * cost;

// ---- Fiche du joueur : effet d'une réponse. Renvoie une phrase, ou '' ----
export function applyGrant(c, g) {
  if (!g) return '';
  const spent = c.pa.spent;
  const buy = (kind, key) => { const e = R.applyBuy(c, kind, key, { cost: 1 }); c.pa.spent = spent; return e.label; };
  switch (g.kind) {
    case 'car': case 'pp': case 'tal': return buy(g.kind, g.key);
    case 'spe': return c.tal[g.key]?.spe ? buy('spe', g.key) : buy('tal', g.key);
    case 'multi': case 'pow': {
      const i = g.kind === 'pow' ? c.pouvoirs.findIndex((p) => p.n === g.n && !p.tal) : c.multi.findIndex((m) => m.t === g.n && (m.label || '') === g.label);
      return i < 0 ? `${g.name} : introuvable sur la fiche, à reporter avec le MJ` : buy(g.kind, i);
    }
    case 'newpow':
      if (!c.pouvoirs.some((p) => p.n === g.n && !p.tal)) c.pouvoirs.push({ n: g.n, r: R.powerDef(g.n)?.a?.inv ? 0 : 2 });
      return `Nouveau pouvoir : ${g.n}`;
    case 'grade': c.grade = g.grade; return `Promotion : grade ${g.grade}`;
    case 'lim': c.limitations.push({ k: g.k, txt: g.txt }); return `${g.k} : ${g.txt}`;
    case 'limoff': {
      const i = c.limitations.findIndex((l) => l.k === g.k && l.txt === g.txt);
      if (i >= 0) c.limitations.splice(i, 1);
      return `${leve(g.k)} : ${g.txt}`;
    }
    // rw : récompense structurée ; une version plus ancienne de l'appli inscrit seulement son nom dans les possessions
    case 'poss': if (g.rw) return RW.give(c, g.rw); c.possessions = [c.possessions, g.txt].filter(Boolean).join('\n'); return `Dans tes possessions : ${g.txt}`;
    case 'choix': c.adm.choix = true; return 'Tu peux choisir ta récompense';
  }
  return '';
}
// Messages pas encore appliqués à cette fiche ; chacun ne l'est qu'une fois (c.adm.seen)
export const unread = (c, st) => (st?.adm?.out?.[c.id] || []).filter((m) => !c.adm?.seen?.includes(m.id));
export function receive(c, st) {
  const l = unread(c, st);
  c.adm ||= {}; c.adm.seen ||= []; c.adm.log ||= [];
  for (const m of l) {
    c.adm.seen.push(m.id);
    const { grant, ...rest } = m;
    c.adm.log.push({ ...rest, eff: applyGrant(c, grant) });
  }
  c.adm.seen = c.adm.seen.slice(-200); c.adm.log = c.adm.log.slice(-40);
  return c.adm.log.slice(-l.length || Infinity);
}

// ---- Registre du MJ ----
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const charOf = (st, id) => { try { return JSON.parse(st.chars[id].json); } catch { return null; } };
const rawPA = (c) => (+c.pa?.total || 0) - (+c.pa?.spent || 0); // PA de la fiche, avant la reprise par le MJ
export const paOf = (reg, id, c) => reg?.chars?.[id]?.pa ?? rawPA(c);

// Reprend les PA des fiches qui arrivent, puis publie le modificateur d'invocation de chacun
function ensure(st, reg) {
  reg.chars ||= {}; reg.dec ||= {};
  for (const id of Object.keys(st.chars || {})) {
    const c = charOf(st, id);
    if (reg.chars[id] || !c || !admType(c)) continue;
    const pa = rawPA(c);
    reg.chars[id] = { init: pa, day0: st.adm.day, pa, log: [] };
  }
}
function entry(st, reg, id, n, label) {
  const r = reg.chars[id]; if (!r || !n) return;
  r.pa += n; r.log.push({ day: st.adm.day, n, label });
}
function send(st, id, msg) {
  const out = (st.adm.out[id] ||= []);
  const seen = new Set(charOf(st, id)?.adm?.seen || []);
  const old = out.filter((m) => seen.has(m.id)).slice(-5); // déjà reçus : on n'en garde que quelques-uns
  st.adm.out[id] = [...out.filter((m) => old.includes(m) || !seen.has(m.id)), { id: uid(), at: Date.now(), day: st.adm.day, ...msg }];
}
// Toute opération du MJ passe par ici : op(st, reg) modifie les deux documents
export function run(st, reg, op) {
  if (!st.adm?.on) throw new Error('L’administration n’est pas activée sur cette table');
  st.adm.req ||= {}; st.adm.out ||= {};
  ensure(st, reg);
  const res = op(st, reg);
  st.adm.mod = {};
  for (const [id, r] of Object.entries(reg.chars)) if (st.chars?.[id]) st.adm.mod[id] = R.invocPaMod(r.pa);
  for (const id of Object.keys(reg.dec)) if (!st.adm.req[id]) delete reg.dec[id]; // demande retirée par le joueur
  return res;
}
export function enable(st, reg, day) { st.adm = { req: {}, out: {}, ...st.adm, on: true, day: st.adm?.day || day }; return run(st, reg, () => {}); }

// Fin de mission. rows : [{ id, verdict, pa, sup, promo, txt }]
export const mission = (name, rows) => (st, reg) => {
  for (const x of rows) {
    const lab = VERDICTS.find((v) => v[0] === x.verdict)[1];
    entry(st, reg, x.id, x.pa, `${name} : ${lab.toLowerCase()}`);
    entry(st, reg, x.id, x.sup, `${name} : avis du supérieur`);
    entry(st, reg, x.id, x.promo, `${name} : critère de promotion`);
    send(st, x.id, { kind: 'verdict', titre: name, verdict: lab, txt: x.txt || '' });
  }
};
export const adjustPA = (id, n, label) => (st, reg) => entry(st, reg, id, n, label);
// Récompense donnée par le MJ sans demande
export const gift = (id, d) => (st, reg) => {
  entry(st, reg, id, -(+d.cost || 0), `Récompense${d.grant?.name ? ' : ' + d.grant.name : ''}`);
  send(st, id, { kind: 'don', titre: REQ.don, txt: d.txt || '', grant: d.grant || null });
};
export const notify = (id, msg) => (st) => send(st, id, msg);
export const lift = (id, l) => notify(id, { kind: 'levee', titre: leve(l.k), grant: { kind: 'limoff', k: l.k, txt: l.txt } });
// dec : { ok, cost, grant, txt, s (saisie du MJ, pour rouvrir la fenêtre) }
export const prepare = (reqId, dec) => (st, reg) => {
  const r = st.adm.req[reqId]; if (!r) throw new Error('Le joueur a retiré cette demande');
  reg.dec[reqId] = { ...dec, due: addDays(r.day || st.adm.day, DELAI) };
  if (reg.dec[reqId].due <= st.adm.day) { answer(reqId)(st, reg); return true; }
};
export const answer = (reqId, dec) => (st, reg) => {
  const r = st.adm.req[reqId]; if (!r) throw new Error('Le joueur a retiré cette demande');
  const d = dec || reg.dec[reqId]; if (!d) throw new Error('Aucune réponse préparée');
  if (d.ok) entry(st, reg, r.char, -(+d.cost || 0), `${REQ[r.type]}${d.grant?.name ? ' : ' + d.grant.name : ''}`);
  send(st, r.char, { kind: 'reponse', ok: !!d.ok, titre: REQ[r.type], q: r.item?.name || r.txt || '', txt: d.txt || '', grant: d.ok ? d.grant || null : null });
  delete st.adm.req[reqId]; delete reg.dec[reqId];
};
// Avance (ou corrige) la date ; les réponses arrivées à échéance partent. Renvoie leur nombre
export const setDay = (day) => (st, reg) => {
  st.adm.day = day; let n = 0;
  for (const [id, d] of Object.entries(reg.dec)) if (st.adm.req[id] && d.due <= day) { answer(id)(st, reg); n++; }
  return n;
};

// ---- Demandes du joueur (document de la table seulement) ----
export const openReq = (st, charId) => Object.entries(st?.adm?.req || {}).map(([id, r]) => ({ id, ...r })).find((r) => r.char === charId) || null;
export function addReq(st, charId, r) {
  if (!st.adm?.on) throw new Error('Le MJ a désactivé l’administration');
  if (openReq(st, charId)) throw new Error('Une demande est déjà en cours');
  (st.adm.req ||= {})[uid()] = { char: charId, type: r.type, txt: r.txt || '', item: r.item || null, ...(r.lim ? { lim: r.lim } : {}), day: st.adm.day, at: Date.now() };
}

// ---- Signalements au MJ ----
// Depuis quel jour le total dépasse-t-il ce seuil sans interruption ? (null : il ne le dépasse pas)
export function sinceAbove(r, th) {
  let pa = r.init; let since = pa > th ? r.day0 : null;
  for (const e of r.log) { pa += e.n; if (pa > th) since ??= e.day; else since = null; }
  return since;
}
const PALIER = { 1: [0, 1, 'un mois'], 2: [10, 12, 'un an'], 3: [20, 60, 'cinq ans'] };
export function promotion(c, r, day) {
  const g = R.gradeGoals(c); if (!g || !r) return null;
  const [th, months, dur] = PALIER[g.next];
  const since = sinceAbove(r, th);
  if (!since || addMonths(since, months) > day) return null;
  if (c.limitations.some((l) => l.k === 'Blâme') || (g.req.foi && c.car.foi < g.req.foi) || (g.req.pp && R.ppMax(c) < g.req.pp)) return null;
  return { grade: g.next, txt: `Plus de ${th} PA depuis ${dur}, aucun blâme${g.next === 3 ? ' ; il faut aussi une action d’éclat' : ''}.` };
}
// Sanctions en cours : sur la fiche, ou envoyées et pas encore reçues (wait)
export const creation = (l) => /^Avertissement de départ/.test(l.txt || ''); // choisi à la création : jamais levé d'office
export function sanctions(c, st) {
  const l = c.limitations.map((x) => ({ k: x.k, txt: x.txt }));
  for (const { grant: g } of unread(c, st)) {
    if (g?.kind === 'lim') l.push({ k: g.k, txt: g.txt, wait: true });
    if (g?.kind === 'limoff') { const i = l.findIndex((x) => x.k === g.k && x.txt === g.txt); if (i >= 0) l.splice(i, 1); }
  }
  return l;
}
const warnings = (c, st) => sanctions(c, st).filter((x) => x.k === 'Avertissement' && !creation(x));
const plusBas = (r) => { let pa = r.init; let min = pa; for (const e of r.log) { pa += e.n; min = Math.min(min, pa); } return min; };
export function alerts(c, st, r) {
  if (!r) return [];
  const w = warnings(c, st); const out = [];
  if (r.pa <= -5 && !w.length) out.push({ k: 'avert', txt: 'Total à -5 PA ou moins : avertissement à infliger.' });
  // Un avertissement donné par le MJ sans que le total soit passé par -5 : à lui seul de décider quand le lever
  if (r.pa >= 0 && plusBas(r) <= -5) for (const l of w) out.push({ k: 'lever', lim: l, txt: `Total remonté à 0 PA ou plus, avertissement à lever : ${l.txt}` });
  const p = promotion(c, r, st.adm.day);
  if (p && !unread(c, st).some((m) => m.grant?.kind === 'grade')) out.push({ k: 'grade', grade: p.grade, txt: `Conditions du grade ${p.grade} remplies. ${p.txt}` });
  return out;
}
