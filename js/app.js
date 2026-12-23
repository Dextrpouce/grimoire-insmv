import * as R from './rules.js';
import { store } from './store.js';
import * as cloud from './cloud.js';
import { mjLock } from './mjlock.js';
import { MANUEL_JOUEUR, MANUEL_MJ } from './manuel.js';
import { table, errText } from './table.js';
import { scen, newNpc, newScene, npcChar, npcStats, gravite, npcFromCharacter, startLive, BOOK, KINDS, newEntry, newChoice, QUICK, quickNpc } from './scenario.js';
import { QUICK_PP } from './data/pnjrapides.js';
import { SCENARIOS_LIVRES } from './data/scenarios-livres.js';
import { HIERARCHIE, SUP_HIER } from './data/hierarchie.js';
import { TABLES_MJ } from './data/tables-mj.js';
import { CARAC_INFO, caracChiffres } from './data/caracs.js';
import { TALENT_FICHE } from './data/talents.js';
import * as slot from './slot.js';
import { applyJournalOp, logJournal, emptyJournal, jUid } from './journal.js';
import { docImg } from './docstore.js';
import * as ADM from './adm.js';
import * as MSG from './messages.js';
import * as notif from './notif.js';
import * as RW from './recompenses.js';

// ---- Ordre de parution des livres (gamme INS/MV 4e, Siroz/Asmodée) ----
// Livre de base fév. 2003 · Écran avr. 2003 · Fire & Ice sept. et nov. 2003 · Jésus Reviens ! janv. 2004 ·
// Les Petites Apocalypses nov. 2004 · Angelots en gelée juin 2005 · La Bible à Dudule sept. 2005 · On Ferme ! oct. 2006
// ---- Icônes de camp : auréole (anges), cornes (démons), œil ouvert (Troisième Force) ----
const CAMP_ICO = {
  ange: '<svg viewBox="0 0 60 18" aria-hidden="true"><ellipse cx="30" cy="9" rx="26" ry="6.5" fill="none" stroke="currentColor" stroke-width="3.2"/></svg>',
  demon: '<svg viewBox="0 0 60 28" aria-hidden="true"><path d="M14 2c2 9 7 15 13 20-7-2-12-7-15-13zM46 2c-2 9-7 15-13 20 7-2 12-7 15-13z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>',
  tiers: '<svg viewBox="0 0 60 28" aria-hidden="true"><path d="M4 14C14 3 46 3 56 14 46 25 14 25 4 14z" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/><circle cx="30" cy="14" r="6.5" fill="none" stroke="currentColor" stroke-width="2.8"/><circle cx="30" cy="14" r="2.4" fill="currentColor"/></svg>',
};
const CAMP_TXT = { ange: 'anges', demon: 'démons', tiers: 'Troisième Force' };
const campIco = (k) => (CAMP_ICO[k] ? `<span class="camp-ico ${k}" title="${CAMP_TXT[k]}">${CAMP_ICO[k]}</span>` : '');
const campTag = (k) => (CAMP_ICO[k] ? `<span class="camp-tag ${k}">${campIco(k)}${CAMP_TXT[k]}</span>` : '');
const BOOK_RANK = [[/édition 2026/i, 0], [/écran/i, 2], [/règles|livre de base|livret (in nomine|magna|ins|mv)/i, 1], [/fire (and|&) ice (2|volume 2)/i, 4], [/fire (and|&) ice/i, 3],
  [/jésus reviens/i, 5], [/petites apocalypses/i, 6], [/angelots/i, 7], [/bible à dudule/i, 8], [/on ferme/i, 9]];
const bookRank = (s) => BOOK_RANK.find(([re]) => re.test(String(s || '')))?.[1] ?? 99;
const byBook = (f) => (a, b) => bookRank(f(a)) - bookRank(f(b)); // tri stable : l'ordre du livre est gardé
// Questionnaires de vie privée (On Ferme !, p. 70) : sortis des tables aléatoires, ils vont dans la page Vie privée du portail
// une question par ligne, réponses « a. … ; b. … » ; « Si … » : question qui dépend de la réponse précédente
const VIE_Q = {};
for (const [id, camp] of [['of-vie-privee-ange', 'ange'], ['of-vie-privee-demon', 'demon']]) {
  const i = TABLES_MJ.findIndex((t) => t.id === id); if (i < 0) continue;
  const t = TABLES_MJ.splice(i, 1)[0]; let base = -1;
  VIE_Q[camp] = { ref: `${t.livre}, ${t.ref}`, qs: t.lignes.map((r, k) => {
    const opts = r.t.split(/\s*;\s*(?=[a-d]\.\s)/).map((x) => { const m = x.trim().match(/^([a-d])\.\s*([\s\S]*?)\.?$/); return m ? { k: m[1], t: m[2] } : null; }).filter(Boolean);
    let dep = null;
    if (/^Si /.test(r.d) && base >= 0) {
      const cond = r.d.slice(3).trim().toLowerCase();
      const prevOpts = t.lignes[base].t.toLowerCase();
      const v = /^[a-d]$/.test(cond) ? cond : (prevOpts.match(new RegExp(`([a-d])\\.\\s*${cond}`)) || [])[1];
      dep = v ? { q: base, v } : null;
    } else base = k;
    return { q: r.d, opts, dep };
  }) };
}
TABLES_MJ.sort(byBook((t) => t.livre));
SCENARIOS_LIVRES.sort(byBook((x) => x.livre));
BOOK.sort(byBook((t) => t.book));

// ================= Utilitaires =================
const $app = document.getElementById('app');
const dlg = document.getElementById('dlg');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
// Markdown léger des scénarios (tables, listes, titres, gras/italique), texte échappé d'abord
function md(src) {
  const inl = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, '$1<i>$2</i>');
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const lines = String(src ?? '').replace(/\r/g, '').split('\n');
  const out = []; let para = [];
  const flush = () => { if (para.length) out.push(`<p>${para.map(inl).join('<br>')}</p>`); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
      flush(); const head = cells(l); const rows = []; i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
      i--;
      out.push(`<div class="md-tw"><table class="ref md-t"><tr>${head.map((c) => `<th>${inl(c)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${head.map((_, j) => `<td>${inl(r[j] || '')}</td>`).join('')}</tr>`).join('')}</table></div>`);
      continue;
    }
    const li = l.match(/^\s*([-*]|\d+[.)])\s+(.*)$/);
    if (li) {
      flush(); const ol = /\d/.test(li[1]); const items = [];
      while (i < lines.length) { const m = lines[i].match(/^\s*([-*]|\d+[.)])\s+(.*)$/); if (!m || /\d/.test(m[1]) !== ol) break; items.push(m[2]); i++; }
      i--;
      out.push(`<${ol ? 'ol' : 'ul'}>${items.map((x) => `<li>${inl(x)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>`);
      continue;
    }
    const h = l.match(/^\s*#{1,6}\s+(.*)$/);
    if (h) { flush(); out.push(`<h4>${inl(h[1])}</h4>`); continue; }
    if (!l.trim()) { flush(); continue; }
    para.push(l);
  }
  flush();
  return `<div class="md">${out.join('')}</div>`;
}
const C = () => store.current();
const L = R.lvl;
const sgn = (n) => (n > 0 ? '+' + n : String(n));
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const ICONS = {
  sheet: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h3"/>',
  sword: '<path d="M20 4l-.6 3.4L10 16.8 7.2 14 16.6 4.6z"/><path d="M5.2 12.4l6.4 6.4"/><path d="M8.4 15.6 4.2 19.8"/>',
  wing: '<path d="M3 20c4-1 7-4 9-9 1-3 4-6 9-7-1 5-3 8-6 10l3 1c-2 2-5 3-8 3l2 1c-3 1-6 1-9 1z"/>',
  book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/><path d="M3 10h18"/>',
  dots: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
  die: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8"/><circle cx="12" cy="17.2" r=".6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 12h6"/>',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V6a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1a5 5 0 0 1-4.3-2.5L4 12.5a1.5 1.5 0 0 1 2.6-1.5L8 13"/>',
  box: '<path d="M4 7h16v4H4z"/><path d="M6 11v8h12v-8"/><path d="M10 14h4"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 20V9"/><path d="M7 14l5-5 5 5"/><path d="M5 4h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  next: '<path d="M5 6l6 6-6 6"/><path d="M12 6l6 6-6 6"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/><path d="M11 13l9-9"/>',
  logout: '<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><rect x="8" y="13" width="8" height="5"/>',
  print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1"/><path d="M7 14h10v6H7z"/>',
  sound: '<path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  medic: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  up: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
  skull: '<path d="M12 3a7 7 0 0 0-7 7v3l2 2v3h10v-3l2-2v-3a7 7 0 0 0-7-7z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/><path d="M10 18v2M14 18v2"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M12 9v11M4 13h16"/><path d="M12 9c-2-4-6-3-5 0M12 9c2-4 6-3 5 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><circle cx="12" cy="18" r=".6"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
// ---- Icônes des boutons : posées d'office sur chaque bouton qui n'en a pas (aide l'œil à trouver le bon bouton) ----
// Clé : data-act / data-ract / data-dact / id du bouton ; sinon d'après son texte. Une fonction choisit selon l'état.
const BTN_ICON = {
  // fiche, combat, sac, pouvoirs, carnet
  attack: 'sword', defense: 'shield', hit: 'heart', 'wound-add': 'plus', 'wound-close': 'check', 'close-med': 'medic', 'close-pp': 'bolt',
  'pf-full': 'heart', 'pp-full': 'refresh', 'pp-1': 'clock', 'pp-to-pf': 'heart', 'pow-use': 'bolt', 'pow-roll': 'die', 'pow-add': 'plus',
  'fx-off': 'stop', 'go-sac': 'bag', 'weapon-add': 'plus', 'armor-add': 'plus', 'sac-add': 'plus', toggle: 'eye',
  'weapon-hand': (b) => (/main/i.test(b.textContent) ? 'hand' : 'box'), 'armor-toggle': (b) => (/port/i.test(b.textContent) ? 'shield' : 'box'),
  'add-multi': 'plus', 'add-lang': 'plus', 'add-exo': 'plus', 'lim-add': 'plus', 'pa-gain': 'star', 'crea-done': 'check', 'crea-cancel': 'x',
  'adv-buy': 'star', 'adv-plan': 'list', 'hier-rules': 'book', 'hier-reward': 'gift', 'hier-invoke': 'wing', help: 'help',
  'table-share': 'send', 'table-push': 'send', 'table-stop': 'x', sync: 'cloud', new: 'plus', import: 'upload', go: 'die',
  // maître de jeu
  'mj-enter': 'crown', 'mj-create': 'plus', 'mj-add': 'plus', 'mj-copy': 'copy', 'mj-link': 'copy', 'mj-close': 'refresh', 'mj-retry': 'refresh', 'mj-kick': 'x',
  'mj-cloud': 'cloud', 'mj-char': 'eye', 'mj-roll': 'die', 'mj-attack': 'sword', 'mj-alea-roll': 'die', 'mj-alea-note': 'edit',
  'mj-cb-impro': 'plus', 'mj-cb-open': 'play', 'mj-sec': 'book',
  'lv-init': 'die', 'lv-iadd': 'plus', 'lv-inext': 'next', 'lv-attack': 'sword', 'lv-hit': 'heart', 'lv-wclose': 'check', 'lv-out': 'skull',
  'lv-end': 'flag', 'lv-back': 'back', 'lv-add': 'plus',
  'sc-finish': 'flag', 'sc-next': 'next', 'sc-reset': 'refresh', 'sc-cur': 'play', 'sc-tab-add': 'die', 'sc-tab-del': 'trash', 'sc-back': 'back', 'sc-create': 'plus', 'sc-library': 'book', 'sc-import': 'upload', 'sc-export': 'download', 'sc-dup': 'copy', 'sc-del': 'trash',
  'sc-live': 'sword', 'sc-scene-add': 'plus', 'sc-scene-del': 'trash', 'sc-scene-up': 'up', 'sc-npc-add': 'plus', 'sc-npc-del': 'trash',
  'sc-npc-dup': 'copy', 'sc-npc-done': 'back', 'sc-npc-best': 'book', 'sc-npc-tobest': 'book', 'sc-npc-import': 'user',
  'sc-w-add': 'plus', 'sc-w-free': 'plus', 'sc-w-del': 'trash', 'sc-p-add': 'plus', 'sc-p-del': 'trash',
  'sc-type-new': 'plus', 'sc-type-quick': 'bolt', 'sc-type-book': 'book', 'sc-type-char': 'user', 'sc-type-import': 'upload',
  'sc-type-export': 'download', 'sc-type-dup': 'copy', 'sc-type-del': 'trash',
  'sc-memo-new': 'edit', 'sc-memo-edit': 'edit', 'sc-memo-done': 'check', 'sc-memo-all': 'list', 'sc-memo-import': 'upload', 'sc-memo-export': 'download',
  'sc-ch-add': 'plus', 'sc-ch-edit': 'edit', 'sc-ch-del': 'trash', 'sc-ch-undo': 'undo',
  // menus et fenêtres
  'portrait-pick': (b) => (b.dataset.cam ? 'camera' : 'image'), 'portrait-change': 'image', 'portrait-del': 'trash',
  close: 'x', export1: 'download', exportAll: 'download', print: 'print', recrea: 'edit', mj: 'crown', cloud: 'cloud', slot: 'die',
  sound: 'sound', notif: 'bell', 'notif-vib': 'bell', 'notif-son': 'sound', 'notif-sys': 'bell', delete: 'trash', mjhome: 'crown', mjquit: 'logout', logout: 'logout', cfgsave: 'save',
};
const BTN_TXT = [[/^(annuler|non|fermer)\b/i, 'x'], [/^(oui|ok|valider|appliquer|enregistrer|terminer|confirmer|entrer)\b/i, 'check'],
  [/^(créer|ajouter|nouveau|nouvelle)\b/i, 'plus'], [/^(lancer|tirer|relancer)\b/i, 'die'], [/(supprim|retirer|effacer|oublier)/i, 'trash'],
  [/export/i, 'download'], [/import/i, 'upload'], [/copier/i, 'copy'], [/(connexion|se connecter|compte)/i, 'user'], [/(noter|modifier)/i, 'edit']];
// Boutons concernés : les .btn, et les grands boutons de menu (.choice) qui ont une action
const NO_ICON = '.seg, .stepper, .pill, .cell, .rt-car, .rt-chips, nav.tabs';
function decorateButtons(root = document) {
  root.querySelectorAll('button.btn, button.choice[data-dact]').forEach((b) => {
    if (b.dataset.ico || b.querySelector('svg, .crest') || b.closest(NO_ICON)) return;
    if (/^\p{Extended_Pictographic}/u.test(b.textContent.trim())) return; // déjà un pictogramme dans le texte (👑 Maître de jeu…)
    b.dataset.ico = '1';
    const k = b.dataset.act || b.dataset.ract || b.dataset.dact || b.id;
    let n = BTN_ICON[k];
    if (typeof n === 'function') n = n(b);
    if (!n) n = BTN_TXT.find(([re]) => re.test(b.textContent.trim()))?.[1];
    if (n && ICONS[n]) b.insertAdjacentHTML('afterbegin', icon(n));
  });
}
let decoQueued = false;
new MutationObserver(() => {
  if (decoQueued) return;
  decoQueued = true;
  requestAnimationFrame(() => { decoQueued = false; decorateButtons(); });
}).observe(document.body, { childList: true, subtree: true });
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
function commit(rerender = true) {
  const c = C();
  if (c) c.updatedAt = Date.now();
  store.save();
  if (c?.table) table.schedule(c, () => { store.save(); const el = document.getElementById('table-status'); if (el) el.textContent = tableStatus(c); });
  if (rerender) render();
}
const F = {
  text: (name, label, val, cls = '', attrs = '') => `<div class="field ${cls}"><label>${label}</label><input name="${name}" value="${esc(val)}" ${attrs}></div>`,
  num: (name, label, val, cls = '', attrs = '') => `<div class="field ${cls}"><label>${label}</label><input type="number" inputmode="numeric" name="${name}" value="${esc(val)}" ${attrs}></div>`,
  area: (name, label, val, cls = 'full') => `<div class="field ${cls}"><label>${label}</label><textarea name="${name}">${esc(val)}</textarea></div>`,
  select: (name, label, val, opts, cls = '') => `<div class="field ${cls}"><label>${label}</label><select name="${name}">${opts.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`;
  }).join('')}</select></div>`,
};

// ================= État de l'interface =================
const ui = {
  tab: (localStorage.getItem('insmv.tab') || 'fiche').replace(/^vie$/, 'carnet'), // Vie privée : devenue une page du portail
  mode: 'normal', // normal | prog | libre | crea
  biblio: 'pouvoirs', q: '', onlyAccess: true, talFilter: 'tous', open: {},
  screen: (localStorage.getItem('insmv.screen') === 'mj' && mjLock.unlocked) ? 'mj' : 'perso', // perso | mj
  mjTab: 'vue', mjChar: null,
  // joueurs | combat | scen | journal | outils (anciens noms : table, memo, alea)
  mjSec: ({ table: 'joueurs', memo: 'journal', alea: 'outils' })[localStorage.getItem('insmv.mjsec')] || localStorage.getItem('insmv.mjsec') || (store.configured ? 'joueurs' : 'scen'),
  memoF: { open: false, pj: '', scen: '' }, // filtres du journal des choix
  scenId: localStorage.getItem('insmv.scen') || null, npcEdit: null, // { scene, npc }
  live: localStorage.getItem('insmv.live') || null, // id de la scène dont le combat est affiché
  jView: 'sessions', jSession: null, jSearch: '', mjJr: localStorage.getItem('insmv.mjjr') || 'choix', // journal de campagne
};
const TABS = [['fiche', 'Fiche', 'sheet'], ['combat', 'Combat', 'sword'], ['pouvoirs', 'Pouvoirs', 'wing'], ['sac', 'Sac', 'bag'], ['carnet', '', 'folder'], ['journal', 'Journal', 'list'], ['biblio', 'Biblio', 'book']];
const MODES = {
  normal: { label: 'Jeu', icon: 'die', desc: 'Pour jouer : tout est verrouillé, toucher une valeur lance un test.' },
  prog: { label: 'PA', icon: 'star', desc: 'Dépenser les points d\'administration (PA) gagnés : caractéristique 2 PA/rang, talent 1 PA (principal + 1 secondaire offert), pouvoir selon son coût, PP 1 PA.' },
  libre: { label: 'Libre', icon: 'edit', desc: 'Corriger ou saisir un personnage existant : tout se modifie sans coût.' },
};
const isEdit = () => ui.mode === 'libre' || ui.mode === 'crea';
const isProg = () => ui.mode === 'prog';

// ---- Infiltrés : un ange de Mathias passe pour un démon, un démon de Zanag pour un ange ----
// c.couverture = { superieur } : le faux supérieur ; le vrai camp reste celui de la fiche (règles, dés, PA).
const INFILTRES = { Mathias: { vrai: 'ange', faux: 'demon', pouvoir: 'Apparence démoniaque' }, Zanag: { vrai: 'demon', faux: 'ange', pouvoir: 'Apparence angélique' } };
const infiltre = (c) => (INFILTRES[c?.superieur] && c.type === INFILTRES[c.superieur].vrai && c.couverture?.superieur ? INFILTRES[c.superieur] : null);
// La fiche telle que la couverture la présente (type et supérieur)
const faux = (c) => { const i = infiltre(c); return i ? { ...c, type: i.faux, tier: 0, superieur: c.couverture.superieur } : c; };
// Couverture affichée ? Non pendant la création, ni quand le joueur a demandé sa vraie identité
const couvert = (c) => !!infiltre(c) && ui.vrai !== c.id && c.creation !== 'crea';
const vue = (c) => (couvert(c) ? faux(c) : c);

// ================= Rendu principal =================
function render() {
  renderLater = false;
  docWatch(); // documents montrés par le MJ (joueur à une table)
  if (ui.screen === 'perso') { const x = C(); jWatch(x?.table && store.configured ? x.table : null); } // journal et courrier de l'administration
  if (ui.screen === 'mj') { document.body.className = 'camp-mj'; $app.innerHTML = renderMJ(); if (ui.jSearch) filterJournal(); hydrateDocImgs(); keepScenePinned(); chatEnd(); notifPoll(); return; }
  const c = C();
  document.body.className = c ? 'camp-' + (R.typeOf(vue(c)).camp) : '';
  if (!c) { $app.innerHTML = renderHome(); notif.hide(); return; }
  if (c.creation === 'crea') ui.mode = 'crea';
  else if (ui.mode === 'crea') ui.mode = 'normal';
  if (ui.mode === 'prog' && admOn(c) && !c.secCredit) ui.mode = 'normal'; // plus de rang offert à placer
  const t = R.typeOf(vue(c));
  const sup = R.supByName(vue(c).superieur);
  const sub = [t.n + (t.tierName ? ' (' + t.tierName + ')' : ''), sup ? (t.camp === 'ange' ? 'de ' : 'de ') + sup.n : '', t.sup ? 'grade ' + (c.grade || 0) : ''].filter(Boolean).join(' · ');
  const st = store.status.state;
  $app.innerHTML = `
  <header class="top">
    <button class="ibtn" data-act="chars" title="Personnages">${icon('folder')}</button>
    ${miniOf(c) ? `<button class="avatar" data-act="chars" style="background-image:url('${miniOf(c)}')" aria-label="Personnages et tables"></button>` : ''}
    <div class="who click" data-act="chars" title="Personnages et tables"><h1>${esc(c.nom || 'Sans nom')} <span class="caret">▾</span></h1><div class="sub">${esc(sub)}${c.table ? ` · <span class="tbl">${esc(c.tableName || c.table)}</span>` : ''}</div></div>
    ${store.configured ? `<button class="ibtn" data-act="sync" title="${esc(store.status.message)}"><span class="sync ${st}"></span></button>` : ''}
    <button class="ibtn" data-act="help" data-v="joueur" title="Manuel du joueur">${icon('help')}</button>
    <button class="ibtn" data-act="freeroll" title="Lancer les dés">${icon('die')}</button>
    ${ui.mode === 'crea' ? '<span class="mode-btn crea">Création</span>' : `<button class="mode-btn ${ui.mode}" data-act="mode">${icon(MODES[ui.mode].icon)}${MODES[ui.mode].label}</button>`}
    <button class="ibtn" data-act="menu" title="Menu">${icon('dots')}</button>
  </header>
  <main class="large">${renderBudget(c)}${couvert(c) ? '' : renderAdvisor(c)}${renderTab(c)}</main>
  <nav class="tabs">${TABS.map(([k, l, ic]) => `<button class="${ui.tab === k ? 'on' : ''}" data-tab="${k}">${icon(ic)}${k === 'carnet' ? `<span class="marque">${siteOf(c).marque}</span>` : l}</button>`).join('')}</nav>`;
  if (ui.tab === 'journal' && ui.jSearch) filterJournal();
  chatEnd();
  notifPoll();
}

function renderHome() {
  return `<div class="home">
    <img class="cover" src="img/accueil.webp" alt="In Nomine Satanis / Magna Veritas">
    <h1>Grimoire INS/MV</h1>
    <p class="muted d">Feuille de personnage et générateur pour In Nomine Satanis / Magna Veritas, 4<sup>e</sup> édition.</p>
    <div class="row" style="justify-content:center;margin-top:14px">
      <button class="btn pri" data-act="new">${icon('plus')} Créer un personnage</button>
      <button class="btn" data-act="import">Importer un fichier</button>
      <button class="btn" data-act="help" data-v="joueur">${icon('help')} Manuel</button>
    </div>
    ${store.configured ? `<div class="row" style="justify-content:center;margin-top:10px">${table.list().filter((t) => !t.mj).map((t) => `<button class="btn pri" data-act="newin" data-id="${esc(t.id)}">${icon('plus')} Personnage pour « ${esc(t.name)} »</button>`).join('')}
      <button class="btn" data-act="join">Rejoindre une table avec un code</button></div>` : ''}
    <div style="margin-top:10px"><button class="btn dark" style="border:1px solid #4a4a55" data-act="mj-enter">${icon('book')} Mode maître de jeu</button></div>
    ${store.configured ? `<div style="margin-top:12px"><button class="btn ghost" style="color:var(--on-dark);border-color:#4a4a55" data-act="sync">${icon('cloud')} Récupérer mes personnages (se connecter)</button>
      <p class="small muted d">${store.status.state === 'needauth' ? 'Tes personnages créés sur un autre appareil apparaîtront ici après connexion.' : esc(store.status.message || '')}</p></div>` : ''}
  </div>`;
}

function renderBudget(c) {
  if (ui.mode === 'crea') {
    const b = R.bilan(c); const t = b.t; const w = R.checks(c);
    const cat = (lab, v, q) => `<div class="${q && (v < q[0] || v > q[1]) ? 'bad' : ''}">${lab}<br><b>${v}</b>${q ? ` <span class="small">/ ${q[0]}–${q[1]}</span>` : ''}</div>`;
    return `<div class="budget"><div class="bt">Création sur mesure <span class="spacer"></span> PA restants <b>${b.reste}</b> / ${b.budget}</div>
      <div class="cats">${cat('Caracs', b.car, t.q.car)}${cat('Talents', b.tal, t.q.tal)}${t.q.pow ? cat('Pouvoirs', b.pow, t.q.pow) : '<div>Pouvoirs<br>—</div>'}${t.nopp ? '<div>PP<br>—</div>' : cat('PP', b.pp, t.tiers ? null : t.q.pp)}</div>
      ${w.length ? `<div class="warn">⚠ ${w.map(esc).join(' · ')}</div>` : ''}
      <div class="small hint" style="margin-top:4px">Talents : ${b.talP} rang(s) principal(aux), ${b.talS} secondaire(s) — 1 PA = 1 principal + 1 secondaire offert.${t.note ? ' ' + esc(t.note) : ''}</div>
      <div class="row end" style="margin-top:6px"><button class="btn sm" data-act="crea-cancel">Abandonner</button><button class="btn sm pri" data-act="crea-done">${icon('check')} Terminer la création</button></div></div>`;
  }
  if (ui.mode === 'prog' && admOn(c)) {
    return `<div class="budget prog"><div class="bt">Rangs offerts <span class="spacer"></span> <b>${c.secCredit || 0}</b></div>
      <div class="small">Chaque rang de talent obtenu offre un rang de talent secondaire : place-le avec un bouton doré « offert », ou dans une langue.</div></div>`;
  }
  if (ui.mode === 'prog') {
    const av = R.paAvail(c);
    return `<div class="budget prog"><div class="bt">Progression <span class="spacer"></span> PA disponibles <b>${av}</b>
      ${c.secCredit ? `<span class="small">+ ${c.secCredit} rang(s) secondaire(s) offert(s)</span>` : ''}</div>
      <div class="small">Boutons dorés : coût en PA. Limites du grade ${c.grade || 0} : caracs ${L(R.gradeMax(c).car)}, talents ${L(R.gradeMax(c).tal)}, pouvoirs ${L(R.gradeMax(c).pow)}, ${R.gradeMax(c).pp} PP.</div></div>`;
  }
  return '';
}

// ================= Conseiller de l'administration (mode PA) =================
const ADV_TAG = { offert: ['★', 'Offert'], grade: ['▲', 'Grade'], superieur: ['✦', 'Supérieur'], rendement: ['⚖', 'Rendement'] };
function renderAdvisor(c) {
  if (ui.mode !== 'prog' || admOn(c) || ui.tab !== 'fiche' && ui.tab !== 'pouvoirs') return '';
  const focus = c.paFocus || 'equilibre';
  const a = R.advise(c, { focus });
  const av = R.paAvail(c);
  const closed = ui.advClosed;
  const tagH = (t) => `<span class="adv-tag ${t}">${ADV_TAG[t][0]} ${ADV_TAG[t][1]}</span>`;
  const row = (x, mode = 'buy') => `<div class="trow adv-row ${mode}">${tagH(x.tag)}<div class="tn"><b>${esc(x.label)}</b>${x.why ? `<br><small>${esc(x.why)}</small>` : ''}
      ${mode === 'target' ? `<br><small class="muted">il manque ${x.cost - av} PA</small>` : mode === 'blocked' ? `<br><small class="muted">bloqué par le plafond du grade ${c.grade || 0}</small>` : ''}</div>
      <span class="cost">${x.free ? 'offert' : x.cost + ' PA'}</span>${mode === 'buy' ? `<button class="btn sm gold" data-act="adv-buy" data-k="${x.kind}" data-key="${esc(String(x.key))}">Acheter</button>` : ''}</div>`;
  const top = a.buy.slice(0, 5);
  const plan = av > 0 && a.buy.length ? R.advisePlan(c, av, { focus }) : null;
  return `<section class="card adv">
    <h2>Conseils de l'administration <span class="tag">${av} PA disponibles</span><button class="ibtn" style="width:30px;height:30px" data-act="adv-toggle" title="${closed ? 'Afficher' : 'Replier'}">${icon(closed ? 'eye' : 'x')}</button></h2>
    ${closed ? '' : `
    <div class="row" style="margin-bottom:6px"><label class="small muted" for="adv-focus">Orientation</label>
      <select id="adv-focus" class="inp" style="max-width:160px">${Object.entries(R.ADV_FOCUS).map(([k, n]) => `<option value="${k}" ${k === focus ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span class="spacer"></span>${a.reserve?.room > 0 && a.reserve.room < av ? `<button class="btn sm" data-act="adv-plan" data-v="${a.reserve.room}">Plan pour ${a.reserve.room} PA (réserve gardée)</button>` : ''}
      ${plan?.steps.length > 1 ? `<button class="btn sm" data-act="adv-plan" data-v="${av}">Plan pour ${av} PA</button>` : ''}</div>
    ${top.length ? top.map((x) => row(x)).join('') : `<p class="small muted">${av > 0 ? 'Aucun achat possible dans les limites du grade.' : 'Aucun PA à dépenser pour l\'instant : c\'est le MJ qui les distribue après chaque mission.'}</p>`}
    ${a.target ? row(a.target, 'target') : ''}
    ${a.blocked.map((x) => row(x, 'blocked')).join('')}
    ${a.reserve ? `<div class="adv-note">⚠ <b>Réserve</b> : ${esc(a.reserve.txt)}</div>` : ''}
    ${a.goals ? `<div class="adv-note muted">Grade ${a.goals.next} : ${esc(a.goals.txt)}</div>` : ''}
    ${rappel('conseil', `Suggestions calculées d'après le supérieur, le grade et les effets réels de chaque achat. Rien n'est obligatoire : chaque achat s'annule depuis l'historique du carnet.`, 'Aide')}`}
  </section>`;
}
function advPlanDialog(c, budget) {
  const focus = c.paFocus || 'equilibre'; const av = Math.min(R.paAvail(c), budget || Infinity);
  const plan = R.advisePlan(c, av, { focus });
  if (!plan.steps.length) return toast('Aucun achat possible');
  dialog(`Plan pour ${av} PA`, `<p class="small muted" style="margin-top:0">Orientation : ${R.ADV_FOCUS[focus]}. Le meilleur achat est choisi, puis tout est recalculé avant le suivant.</p>
    ${plan.steps.map((st, i) => `<div class="trow small"><span class="muted">${i + 1}.</span><span class="adv-tag ${st.tag}">${ADV_TAG[st.tag][0]}</span><div class="tn">${esc(st.label)}</div><b>${st.cost ? st.cost + ' PA' : 'offert'}</b></div>`).join('')}
    <p class="small">Total : <b>${plan.spent} PA</b>${plan.left ? `, il reste ${plan.left} PA` : ''}.</p>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="adv-plan-go">Tout acheter</button>`);
  dlg.querySelector('#adv-plan-go').onclick = () => {
    let n = 0;
    for (const st of plan.steps) { if (!buy(st.kind, st.key, { silent: true })) break; n++; }
    closeDlg(); commit();
    toast(n === plan.steps.length ? `${n} achat(s) effectué(s)` : `${n} achat(s) sur ${plan.steps.length} : le plan a changé en cours de route`);
  };
}

function renderTab(c) {
  switch (ui.tab) {
    case 'combat': return renderCombat(c);
    case 'sac': return renderSac(c);
    case 'pouvoirs': return renderPouvoirs(c);
    case 'carnet': return renderCarnet(c);
    case 'journal': return renderJournal();
    case 'biblio': return renderBiblio(c);
    default: return renderFiche(c);
  }
}

// Deux colonnes sur tablette : cartes données dans l'ordre du téléphone (une colonne), droite = rangs des cartes de la colonne de droite
function cols2(cartes, droite) {
  const col = (d) => `<div class="col">${cartes.map((h, i) => (droite.includes(i) === d && h.trim() ? `<div style="order:${i}">${h}</div>` : '')).join('')}</div>`;
  return `<div class="cols">${col(false)}${col(true)}</div>`;
}
// Texte de règles (« Rappel des règles ») ou d'explication (« Aide ») : toujours la même ligne repliée, en bas de la carte
function rappel(key, html, titre = 'Rappel des règles') {
  const on = !!ui.open['r-' + key];
  return `<div class="rappel ${on ? 'on' : ''}"><button data-act="toggle" data-key="r-${key}" aria-expanded="${on}"><span class="rappel-i">${titre === 'Aide' ? '?' : '§'}</span>${titre}<i class="rt-chev ${on ? 'open' : ''}">⌄</i></button>${on ? `<div class="rappel-t">${html}</div>` : ''}</div>`;
}

// ================= Fiche =================
function pmButtons(kind, key, sub = '') {
  const c = C();
  if (isEdit()) {
    return `<span class="pm"><button data-act="dec" data-k="${kind}" data-key="${esc(key)}" data-sub="${sub}">–</button><button class="plus" data-act="inc" data-k="${kind}" data-key="${esc(key)}" data-sub="${sub}">+</button></span>`;
  }
  if (isProg()) {
    const q = progQuote(c, kind, key, sub);
    if (!q || (admOn(c) && !q.free)) return '';
    return `<span class="pm"><span class="cost">${q.label}</span><button class="gold" ${q.ok ? '' : 'disabled'} data-act="buy" data-k="${kind}" data-key="${esc(key)}" data-sub="${sub}">+</button></span>`;
  }
  return '';
}

function renderFiche(c) {
  const a = R.annexes(c); const t = R.typeOf(c);
  const caracs = R.CARACS.map((k) => {
    const name = R.caracName(c, k.k); const jeu = ui.mode === 'normal'; const base = R.carEff(c, k.k); const v = carJ(c, k.k);
    const inner = `<div class="ab">${k.k === 'foi' && R.usesChance(c) ? 'Ch' : k.ab}</div><div class="v ${jeu && v !== base ? 'fx' : ''}">${L(jeu ? v : c.car[k.k])}</div><div class="n">${name}${jeu && v !== base ? ` <span class="fx">(base ${L(base)})</span>` : ''}${jeu && bonSur(c, 'car:' + k.k) ? ` <span class="fx">${sgn(bonSur(c, 'car:' + k.k))} col.</span>` : ''}</div>`;
    return `<div class="carac-w">${ui.mode === 'normal' ? `<button class="carac" data-act="roll-car" data-key="${k.k}">${inner}</button>` : `<div class="carac">${inner}</div>`}
      <button class="carac-i" data-act="carac-info" data-key="${k.k}" aria-label="${name} : ce que dit le livre">i</button>
      ${ui.mode !== 'normal' ? `<div style="text-align:center;margin-top:4px">${pmButtons('car', k.k)}</div>` : ''}</div>`;
  }).join('');
  const ppm = R.ppMax(c); const fxb = ui.mode === 'normal' ? fxBox(c) : '';
  return `
  ${fxb ? `<section class="card"><h2>Pouvoirs et effets actifs</h2>${fxb}</section>` : ''}<section class="card">
    <h2>Caractéristiques <span class="tag">base 2 · un « + » = un rang</span></h2>
    <div class="grid g3 g-md-6">${caracs}</div>
    <div class="annexes">
      <span class="pill"><b>${a.pf}</b> PF</span>
      ${t.nopp ? '' : `<span class="pill"><b>${ppm}</b> PP</span>`}
      <span class="pill light">BL <b>${a.bl}</b></span><span class="pill light">BG <b>${a.bg}</b></span><span class="pill light">BF <b>${a.bf}</b></span><span class="pill light">MS <b>${a.ms}</b></span>
    </div>
    ${!t.nopp && (isEdit() || isProg()) ? `<div class="row" style="margin-top:8px"><span class="small muted">PP : base ${a.ppBase} (Vo + ${R.usesChance(c) ? 'Ch' : 'Foi'}) + achetés ${c.ppAchat || 0} + bonus ${c.ppBonus || 0}</span><span class="spacer"></span>${pmButtons('pp', 'pp')}</div>` : ''}
  </section>
  ${renderTalents(c)}`;
}

// Bouton « i » d'un talent : ouvre sa fiche du livre (i = numéro du hobby ou métier)
const talInfoBtn = (name, i = '') => `<button class="tal-i" data-act="tal-info" data-key="${esc(name)}" data-i="${i}" aria-label="${esc(name)} : ce que dit le livre">i</button>`;
function talentRow(c, name) {
  const d = R.talentDef(name);
  const t = c.tal[name] || {};
  const jeu = ui.mode === 'normal' ? enJeu(c) : c; // les caractéristiques augmentées par un pouvoir relèvent leurs talents
  const base = R.talentBase(jeu, name); const plus = base !== R.talentBase(c, name);
  const lvlG = base + (+t.r || 0);
  const novice = d && !d.inne && !(+t.r) && !(t.spe && +t.sr);
  const cat = R.talentCat(c, name);
  const speHtml = d && d.kind === 's' ? (t.spe
    ? `<button class="spe" data-act="spe" data-key="${esc(name)}">${esc(t.spe)} ${L(base + (+t.sr || 0))}</button>`
    : (isEdit() ? `<button class="spe" data-act="spe" data-key="${esc(name)}">+ spécialité</button>` : '')) : '';
  const click = ui.mode === 'normal' ? `class="trow click" data-act="roll-tal" data-key="${esc(name)}"` : 'class="trow"';
  const speBtns = d && d.kind === 's' && t.spe && ui.mode !== 'normal' ? `<span class="small muted">spé.</span>${pmButtons('spe', name)}` : '';
  return `<div ${click}>
    <div class="tn">${esc(name)}${talInfoBtn(name)} ${speHtml}${novice ? '<span class="novice">novice</span>' : ''} <small>${d?.car ? R.caracName(c, d.car) : 'aucune'} · ${d?.inne ? 'inné' : 'acquis'}${d?.cat === 'e' || d?.cat === 'psi' ? (cat === 's' ? ' · secondaire pour ce supérieur' : ' · exotique') : ''}</small></div>
    ${speBtns}
    ${ui.mode === 'normal' && bonSur(c, name) ? `<span class="col-fx">${sgn(bonSur(c, name))} col.</span>` : ''}<div class="tl ${+t.r ? '' : 'base'} ${plus ? 'fx' : ''}">${L(lvlG)}</div>
    ${ui.mode !== 'normal' ? pmButtons('tal', name) : ''}
  </div>`;
}

function renderTalents(c) {
  const shown = (cat) => R.TALENTS.filter((t) => t.cat === cat && t.kind !== 'm' && t.kind !== 'lang');
  const filt = (list) => (ui.talFilter === 'acquis' ? list.filter((t) => +c.tal[t.n]?.r || c.tal[t.n]?.spe) : list);
  const exo = R.TALENTS.filter((t) => (t.cat === 'e' || t.cat === 'psi') && (c.tal[t.n] || (t.cat === 'psi' && c.type === 'psi')));
  const multi = c.multi.map((m, i) => `<div class="trow ${ui.mode === 'normal' ? 'click' : ''}" ${ui.mode === 'normal' ? `data-act="roll-multi" data-i="${i}"` : ''}>
      <div class="tn">${esc(m.t)}${talInfoBtn(m.t, i)} <button class="spe" data-act="multi-edit" data-i="${i}">${esc(m.label || '?')}</button></div>
      <div class="tl">${L(2 + (+m.r || 0))}</div>
      ${isEdit() ? `<span class="pm"><button data-act="dec" data-k="multi" data-key="${i}">–</button><button class="plus" data-act="inc" data-k="multi" data-key="${i}">+</button></span>` : ''}
      ${isProg() ? pmButtons('multi', i) : ''}
    </div>`).join('');
  return `
  <section class="card">
    <h2>Talents <span class="tag"><span class="seg"><button class="${ui.talFilter === 'tous' ? 'on' : ''}" data-act="talf" data-v="tous">Tous</button><button class="${ui.talFilter === 'acquis' ? 'on' : ''}" data-act="talf" data-v="acquis">Développés</button></span></span></h2>
    <div class="cols2 tal">
      <h3>Principaux</h3>${filt(shown('p')).map((t) => talentRow(c, t.n)).join('')}
      <h3>Secondaires</h3>${filt(shown('s')).map((t) => talentRow(c, t.n)).join('')}
      ${exo.length ? `<h3>Exotiques</h3>${exo.map((t) => talentRow(c, t.n)).join('')}` : ''}
      <h3>Hobbies et métiers</h3>${multi || '<div class="empty">Aucun</div>'}
      <h3>Langues${talInfoBtn('Langues')}</h3>
      <div class="row">${c.langues.map((l, i) => `<span class="pill light">${esc(l)}${isEdit() ? ` <button class="spe" data-act="lang-del" data-i="${i}">×</button>` : ''}</span>`).join('') || '<span class="empty">Langue maternelle uniquement</span>'}</div>
    </div>
    ${isEdit() || isProg() ? `<div class="row" style="margin-top:10px">
      <button class="btn sm" data-act="add-exo">${icon('plus')} Talent exotique</button>
      <button class="btn sm" data-act="add-multi" data-v="Hobby">${icon('plus')} Hobby</button>
      <button class="btn sm" data-act="add-multi" data-v="Métier">${icon('plus')} Métier</button>
      <button class="btn sm" data-act="add-lang">${icon('plus')} Langue</button></div>` : ''}
    ${rappel('tal', `Niveau de base = moitié de la caractéristique associée (1 si aucune). Un talent acquis au niveau de base ne permet que des tâches simples (« novice »). Le niveau général d'un talent spécifique ne peut dépasser celui de sa spécialité.`)}
  </section>`;
}

// ================= Combat =================
function bar(cur, max, cls = '') {
  const p = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  return `<div class="bar ${cls} ${cur <= max / 4 ? 'low' : ''}"><span style="width:${p}%"></span><em>${cur} / ${max}</em></div>`;
}
function renderCombat(c) {
  const a = R.annexes(c); const t = R.typeOf(c);
  const ppm = R.ppMax(c);
  if (c.pfCur == null) c.pfCur = a.pf;
  if (c.ppCur == null) c.ppCur = ppm;
  const malus = R.woundMalus(c);
  const prot = c.armures.filter((x) => x.portee !== false && !/bouclier/i.test(x.n + x.q)).reduce((s, x) => s + (+x.p || 0), 0);
  const inHand = c.armes.map((w, i) => ({ w, i })).filter(({ w }) => w.main !== false && !isBare(w));
  const weaponRow = (w, attrs, note = '') => {
    const tl = weaponLevel(c, w); const wf = weaponFx(c, w); const fo = effFo(c);
    return `<div class="trow ${w.mag && !w.mag.perm ? 'pow-cb' : ''}">
      <div class="tn"><b>${esc(w.n)}</b><br><small>${esc(w.talent)}${w.spe ? ' (' + esc(w.spe) + ')' : ''} ${L(tl)} · précision ${sgn((+w.prec || 0) + wf.prec)} · puissance ${sgn((+w.puis || 0) + wf.puis)}${w.melee ? ` + Force ${fo}` : ''}${w.q ? ' · ' + esc(w.q) : ''}${note ? `<br><i>${note}</i>` : ''}</small>
        ${fxLine([...colFx(c).map((f) => `${esc(f.n)} : ${esc(f.txt)}`), ...wf.list.map((f) => `${esc(f.n)} : ${[f.prec ? `précision +${f.prec}` : '', f.puis ? `puissance +${f.puis}` : ''].filter(Boolean).join(', ')}`), ...wf.force.map((f) => `${esc(f.n)} : Force +${f.force} rang(s)`)])}</div>
      ${w.mag && !w.mag.perm ? magKeep('arme', w, c.armes.indexOf(w)) : ''}<button class="btn sm pri" ${attrs}>Attaquer</button>
    </div>`;
  };
  const weapons = inHand.map(({ w, i }) => weaponRow(w, `data-act="attack" data-i="${i}"`)).join('')
    + naturels(c).map((w) => weaponRow(w, `data-act="attack-nu" data-key="${esc(w.n)}"`, w.note || '')).join(''); // Arts martiaux et membres exotiques sortis
  // Corps à corps (table 20) : toujours disponible, dans un tiroir ; ouvert d'office sans arme en main ou pendant une lutte
  const lutte = hasFx(c, 'Lutte'); const nuesOpen = ui.open.nues ?? (!inHand.length || lutte);
  const nues = bareFor(c).map((n) => weaponRow(bareWeapon(n), `data-act="attack-nu" data-key="${esc(n)}"`,
    BARE_NOTE[n] || (lutte && n !== 'Lutte' ? 'pas pendant une lutte' : ''))).join('');
  const stowed = c.armes.filter((w) => w.main === false && !isBare(w)).length;
  const worn = c.armures.filter((x) => x.portee !== false);
  const combatPows = c.pouvoirs.map((p, i) => ({ p, i })).filter(({ p }) => isCombatPower(p.n));
  const fx = activeFx(c);
  const human = t.camp === 'neutre' && R.usesChance(c);
  const etats = [c.pfCur <= -5 || (human && c.pfCur <= 0) ? 'Assommé' : c.pfCur <= 0 ? 'Étourdi (garde ses facultés mentales)' : ''].filter(Boolean);
  const fxCard = fxBox(c, etats);
  const dfx = defFx(c); const supM = fx.find((f) => f.n === 'Supériorité martiale');
  const pfx = protFx(c);
  return cols2([`
  <section class="card">
    <h2>État <span class="tag">${malus ? `malus des blessures ouvertes ${malus} col.` : 'aucun malus'}</span></h2>
    ${fxCard}
    <div class="tracker"><span class="lab">PF</span>${bar(c.pfCur, a.pf, 'pf')}<span class="pm"><button data-act="pf" data-v="-1">–</button><button class="plus" data-act="pf" data-v="1">+</button></span></div>
    ${t.nopp ? '' : `<div class="tracker" style="margin-top:8px"><span class="lab">PP</span>${bar(c.ppCur, ppm)}<span class="pm"><button data-act="pp" data-v="-1">–</button><button class="plus" data-act="pp" data-v="1">+</button></span></div>`}
    <div class="row" style="margin-top:10px">
      <button class="btn sm" data-act="pf-full">PF au maximum</button>
      ${t.nopp ? '' : `<button class="btn sm" data-act="pp-1">+1 PP (6 h sans pouvoir)</button><button class="btn sm" data-act="pp-full">PP au maximum</button><button class="btn sm" data-act="pp-to-pf">1 PP → 1 PF</button>`}
    </div>
    ${rappel('etat', `${t.camp === 'neutre' && R.usesChance(c) ? 'Un humain à 0 PF est assommé (coma si blessures ouvertes) ; il récupère 1 PF par heure de repos.' : 'À 0 PF, l\'ange ou le démon est étourdi (il garde ses facultés mentales) ; à –5, assommé. Récupère 1 PF par minute.'}${R.supByName(vue(c).superieur)?.rec ? ' Récupération des PP : ' + esc(R.supByName(vue(c).superieur).rec) + '.' : ''}`)}
  </section>`, `
  <section class="card">
    <h2>Blessures</h2>
    <div class="seuils"><div>BL<b>${a.bl}</b></div><div>BG<b>${a.bg}</b></div><div>BF<b>${a.bf}</b></div><div>MS<b>${a.ms}</b></div></div>
    <div style="margin-top:8px">${c.blessures.map((b, i) => `<div class="wound">
      <span class="g ${b.g}">${b.g}</span>
      <div class="tn">${R.BLESSURES[b.g].n} ${b.note ? '<small class="muted">' + esc(b.note) + '</small>' : ''}<br><small class="muted">${b.ouverte ? `Ouverte${R.BLESSURES[b.g].malus ? ' · ' + R.BLESSURES[b.g].malus + ' col.' : ''} · hémorragie ${b.g === 'BL' ? 'rare' : '1 chance sur 6'}` : 'Refermée'}</small></div>
      ${b.ouverte && canSelfHeal(c) ? `<button class="btn sm" data-act="close-med" data-i="${i}">Médecine</button>${t.nopp ? '' : `<button class="btn sm" data-act="close-pp" data-i="${i}">${R.GUERISON[b.g][1]} PP</button>`}` : ''}
      ${b.ouverte ? `<button class="btn sm" data-act="wound-close" data-i="${i}">Fermer</button>` : ''}
      ${b.g !== 'MS' && powBest(c, 'Régénération') ? `<button class="btn sm" data-act="wound-regen" data-i="${i}" title="Une fois par heure : un cran de moins">Régénérer</button>` : ''}
      <button class="ibtn" style="width:32px;height:32px" data-act="wound-del" data-i="${i}" title="Guérie">${icon('x')}</button>
    </div>`).join('') || '<div class="empty">Aucune blessure</div>'}</div>
    <div class="row" style="margin-top:8px"><button class="btn pri" data-act="hit">${icon('heart')} Encaisser un coup</button><button class="btn" data-act="wound-add">Ajouter une blessure</button>${c.blessures.length ? '<button class="btn" data-act="wound-soin" title="Le pouvoir Guérison de quelqu’un d’autre : la blessure disparaît et rend ses PF">Guérison reçue</button>' : ''}</div>
    ${rappel('bless', `Perte de PF : BL 1, BG 2, BF 4, MS 12 (ou la mort ; une créature surnaturelle survit sur un test standard de Force). Refermer une blessure : 1 minute et un test de Médecine (BL facile, BG difficile, BF très difficile, MS incroyable) ou 1 seconde et 1/2/4/12 PP.`)}
  </section>`, `
  <section class="card">
    <h2>Attaques <span class="tag">Défense ${L(talJ(c, 'Défense'))}</span></h2>
    ${weapons}${magCalls(c, 'arme')}
    ${weapons || magCalls(c, 'arme') ? '' : `<div class="empty">${stowed ? 'Aucune arme en main' : 'Aucune arme'}</div>`}
    <button class="tiroir" data-act="nues" data-v="${nuesOpen ? '' : '1'}" aria-expanded="${!!nuesOpen}"><b>Corps à corps</b> <small>coups, morsure, lutte… · ${L(talJ(c, 'Corps à corps'))}</small><i class="rt-chev ${nuesOpen ? 'open' : ''}">⌄</i></button>
    ${nuesOpen ? nues : ''}
    <div class="row" style="margin-top:8px">
      <button class="btn pri" data-act="defense">Se défendre</button>
      ${fxLine([...dfx.map((f) => `${esc(f.n)} : Défense ${sgn(f.v)}${f.once ? ' (prochain jet)' : ''}`), ...fx.filter((f) => f.adv).map((f) => `${esc(f.n)} : adversaires ${esc(f.adv)}`), ...(supM ? [`Supériorité martiale : adversaires −${half(R.lvlInt(powBest(c, supM.n).r))} col. pour t’attaquer`] : [])])}
      <span class="spacer"></span>
      <button class="btn sm ghost" data-act="go-sac">${icon('bag')} ${stowed ? `${stowed} arme(s) rangée(s) · ` : ''}Gérer dans le Sac</button>
    </div>
    ${rappel('att', `Attaque et défense : test résisté. Si la défense réussit, sa MR est retranchée à celle de l'attaquant ; le coup porte si la MR finale est positive ou nulle. <b>Niveau de dommage</b> = MR finale + puissance de l'arme (+ Force au contact) – protection. <b>Poing américain, bottes ferrées, casque</b> : leurs attaques s’ajoutent au corps à corps s’ils sont dans l’équipement du Sac.`)}
  </section>`, renderCombatTalents(c), `
  <section class="card">
    <h2>Protection <span class="tag">${prot}${pfx.length ? ` + ${pfx.reduce((t2, f) => t2 + f.prot, 0)} (pouvoirs)` : ''}</span></h2>
    ${worn.length ? `<div class="small">${worn.map((x) => `<b>${esc(x.n)}</b> ${x.p}${x.q ? ` <span class="muted">(${esc(x.q)})</span>` : ''}`).join('<br>')}</div>` : (pfx.length ? '' : '<div class="empty">Aucune armure portée</div>')}
    ${worn.filter((x) => x.mag && !x.mag.perm).map((x) => `<div class="row" style="margin-top:6px"><span class="small">${esc(x.n)}</span>${magKeep('armure', x, c.armures.indexOf(x))}</div>`).join('')}${magCalls(c, 'armure')}
    ${fxLine(pfx.map((f) => `${esc(f.n)} : +${f.prot} contre les attaques ${esc(f.vs)}${f.note ? ' · ' + esc(f.note) : ''}`))}
    <div class="row" style="margin-top:6px"><span class="spacer"></span><button class="btn sm ghost" data-act="go-sac">${icon('bag')} Armures dans le Sac</button></div>
    ${rappel('prot', `Couverture partielle : ignorée sur un double ou un triple de l'attaquant ; importante : sur un triple.`)}
  </section>`, `
  ${combatPows.length ? `<section class="card">
    <h2>Pouvoirs de combat ${t.nopp ? '' : `<span class="tag">${c.ppCur} / ${ppm} PP</span>`}</h2>
    ${combatPows.map(({ p, i }) => {
      const d = R.powerDef(p.n) || {}; const par = d.parent ? R.powerDef(d.parent) : null; const pp = ppCostOf(d.act || par?.act);
      const inv = (d.a && d.a.inv) || !p.r; const q = d.q || par?.q;
      return `<div class="trow pow-cb"><div class="tn"><b>${esc(p.n)}</b>${actifTag(c, p.n)}${p.tal ? ' <span class="badge">talisman</span>' : ''}${inv ? '' : ` <span class="muted">${L(p.r)}</span>`}<br><small>${esc(d.s || par?.s || '')}${powWeapon(p) ? `<br>${powStats(c, p)} · ${esc(powWeapon(p).q)}` : q && q !== '—' ? ' · ' + esc(q) : ''}</small></div>
        ${powBtn(c, p, i, pp)}
        ${inv ? '' : `<button class="btn sm" data-act="pow-roll" data-i="${i}" title="Lance le test sans dépenser de PP">Test</button>`}</div>`;
    }).join('')}
    ${rappel('powcb', `Tous les pouvoirs, avec leur description, sont dans l'onglet Pouvoirs.`, 'Aide')}
  </section>` : ''}${renderServants(c)}`, `
  <section class="card">
    <h2>Modificateurs</h2>
    ${rappel('modifs', `<table class="ref">${R.MODIFS_ATTAQUE.map(([a2, b]) => `<tr><td>${a2}</td><td>${b}</td></tr>`).join('')}</table>
    <p>Main gauche (Ag 3) : +1 Combat, +1 Défense, –1 puissance. Deux armes (Fo 3) : +1 Combat, +1 puissance, –1 Défense. Arme à deux mains tenue à une main (Fo 4) : –1 puissance. Talent inférieur à 2 : une attaque tous les deux tours.</p>`)}
  </section>`], [2, 3, 5]);
}
// ---- Effets actifs des pouvoirs (texte des pouvoirs, livre de règles chap. 3) ----
// n = niveau du pouvoir (sans les « + »). prot : protection contre « vs » ; force : rangs de Force ;
// def : colonnes au test de Défense (once : seulement le prochain) ; prec/puis : bonus aux attaques,
// scope : all (toutes les armes), contact (armes de contact), mains (Corps à corps, mains nues) ; note : rappel affiché
const half = (n, up) => (up ? Math.ceil(n / 2) : Math.floor(n / 2));
const POW_FX = {
  'Armure corporelle': (n) => ({ prot: n + 1, vs: 'solides et énergie' }),
  'Champ de force': (n) => ({ prot: n + 1, vs: 'solides' }),
  'Rebond': (n) => ({ prot: n, vs: 'solides', note: 'blessé : 2 PP pour renvoyer le coup à l’agresseur' }),
  'Couche de glace': (n) => ({ prot: n + 2, vs: 'solides et feu' }),
  'Champ magnétique': (n) => ({ prot: n + 2, vs: 'métal et électricité', bon: [{ t: 'Combat', v: -2, si: 'arme métallique en main' }] }),
  'Graisse': (n) => ({ prot: n, vs: 'solides' }),
  'Élastique': (n) => ({ prot: n + 1, vs: 'contondantes', note: 'frapper au contact jusqu’à portée moyenne : puissance −2' }),
  'Colère divine': (n) => ({ prot: n + 1, vs: 'solides et énergie', puis: n + 2, scope: 'contact' }),
  'Tourbillon de feu': (n) => ({ prot: n + 3, vs: 'froid et glace', puis: n, scope: 'mains', touche: n + 5 }),
  'Champ électrique': (n) => ({ puis: n, scope: 'mains', touche: n + 3 }),
  'Peau acide': (n) => ({ puis: n, scope: 'mains', touche: n + 3 }),
  'Furie': (n) => ({ force: n + 1, def: -2 }),
  'Fureur guerrière': (n) => ({ force: n + 1, def: -2, note: 'impossible d’arrêter tant qu’il reste des ennemis et des PP' }),
  'Feu prométhéen': (n) => ({ puis: n + 2, scope: 'all' }),
  'Arme exaltée': (n) => ({ prec: half(n), puis: half(n, true), scope: 'all' }),
  'Supériorité martiale': (n) => ({ prec: half(n, true), scope: 'tout', note: `ses adversaires : −${half(n)} col. pour l’attaquer` }),
  'Juste-lame': (n) => ({ note: `+${n + 3} puissance contre les forces du mal (épées)` }),
  'Esquive acrobatique': (n) => ({ def: 2 * n + 3, once: true, note: 'même contre une attaque normalement imparable' }),
  'Forme de combat': (n) => ({ force: half(n), prot: half(n, true), vs: 'solides, énergie et toute attaque physique' }),
  'Réduction': (n) => ({ def: n, bon: [{ t: 'Discrétion', v: n }], note: `taille divisée par ${2 ** n}` }),
  // bon : colonnes sur un talent, une caractéristique (car:vo), les attaques (att) ou tout jet (*).
  // Avec « si », le bonus dépend de la situation : une case à cocher dans la fenêtre de jet
  'Caméléon': (n) => ({ bon: [{ t: 'Discrétion', v: n + 4 }, { t: 'Défense', v: n, si: 'attaque à distance' }], note: 'sans vêtements' }),
  'Obscurité': (n) => ({ bon: [{ t: 'Discrétion', v: n + 3 }, { t: 'Défense', v: n + 3, si: 'attaque à distance, tireur de Perception inférieure à 5' }] }),
  'Invisibilité': () => ({ def: 4, bon: [{ t: 'Discrétion', v: 10 }], adv: '−10 col. pour t’attaquer, s’ils te savent là' }),
  'Aura d\'inattention': (n) => ({ bon: [{ t: 'Discrétion', v: n }], note: 'cesse si tu agresses quelqu’un ou lui parles' }),
  'Lueur insoutenable': (n) => ({ adv: `−${n + 3} col. au Tir, −${half(n + 3)} au contact pour t’attaquer` }),
  'Polymorphie': (n) => ({ bon: [{ t: 'Baratin', v: n + 4, si: 'te faire passer pour la personne imitée' }] }),
  'Corps de rêve': (n) => ({ bon: [{ t: 'car:pr', v: n }, { t: 'Baratin', v: n }, { t: 'Kama sutra', v: n }, { t: 'Séduction', v: 2 * n }] }),
  'Némésis': (n) => ({ fixe: true, bon: [{ t: 'att', v: half(n, true), si: 'contre ton ennemi juré' }, ...(half(n) ? [{ t: 'Défense', v: half(n), si: 'contre ton ennemi juré' }, { t: 'car:vo', v: half(n), si: 'contre ton ennemi juré' }, { t: 'car:foi', v: half(n), si: 'contre ton ennemi juré' }] : [])], note: 'jusqu’à sa mort, un an au plus' }),
  'Parasite intellectuel': (n) => ({ bon: ['Culture générale', 'Médecine', 'Informatique', 'Science', 'Technique', 'Savoir criminel', 'Savoir d\'espion', 'Savoir militaire', 'Savoir occulte'].map((t) => ({ t, v: n, si: 'quelqu’un aux alentours a ce talent' })) }),
  'Aura de courage': (n) => ({ bon: [{ t: 'car:vo', v: n, si: 'contre la peur ou une attaque mentale' }], note: 'tes alliés proches aussi' }),
  'Humanité': (n) => ({ bon: [{ t: 'car:foi', v: n, si: 'contre une lecture d’aura' }], note: 'aura d’un humain normal' }),
  'Volonté supra-normale': (n) => ({ once: true, bon: [{ t: 'car:vo', v: n, si: 'contre une attaque mentale' }, { t: 'car:fo', v: n, si: 'contre une attaque mentale' }] }),
  'Triche': (n) => ({ once: true, bon: [{ t: '*', v: n + 3, si: 'une action où la chance joue' }], apres: `Triche : un malus de ${n + 3} colonnes tombera dans 1d6 actions (dé secret du MJ)` }),
  'Coup de bol': (n) => ({ once: true, bon: [{ t: '*', v: n, si: 'relance d’un jet' }], note: 'une fois par heure de jeu ; le second résultat compte, même moins bon' }),
  'Feu de Prométhée': (n) => ({ puis: n, scope: 'contact', note: 'arme de contact en métal' }),
  // car : caractéristique augmentée de « rangs », avec ses talents associés ; PF, PP et seuils ne changent pas
  'Augmentation de Force': (n) => ({ car: 'fo', rangs: n }),
  'Augmentation d\'Agilité': (n) => ({ car: 'ag', rangs: n }),
  'Augmentation de Perception': (n) => ({ car: 'pe', rangs: n }),
  'Augmentation de Volonté': (n) => ({ car: 'vo', rangs: n }),
  'Augmentation de Présence': (n) => ({ car: 'pr', rangs: n }),
  'Augmentation de Foi': (n) => ({ car: 'foi', rangs: n }),
};
// Membres exotiques (règles p. 72) : [précision, puissance, qualités, rappel]. Payés une fois, 1 PP pour les rentrer
// Pouvoirs permanents : rien à activer, leurs cases apparaissent d'elles-mêmes dans les jets concernés
const PERM_FX = {
  'Esprit chaotique': () => [{ t: 'car:vo', v: 4, si: 'contre une attaque mentale' }],
  'Immunité contre les maladies et les poisons': () => [{ t: 'car:fo', v: 10, si: 'pouvoir de poison ou de maladie' }],
  'Régénération': (n) => [{ t: 'car:fo', v: n, si: 'survivre à une mort subite' }],
};
const MEMBRES = {
  crocs: [3, 1, '', 'pendant une lutte'], dard: [3, 1, ''], 'dents de sabre': [2, 2, ''], ergots: [1, 3, ''],
  'grandes cornes': [0, 4, 'Adaptée à la charge'], griffes: [0, 4, ''], 'langue barbelée': [0, 3, 'Portée très courte'],
  'langue blindée': [0, 1, 'Portée courte, Non-létal'], 'ongles d\'acier': [2, 2, ''], 'petites cornes': [-2, 1, ''],
  'queue barbelée': [2, 3, ''], 'queue blindée': [0, 3, 'Non-létal'], sabots: [0, 2, 'Non-létal'], tentacules: [2, 1, 'Portée très courte'],
};
function membreWeapon(n) {
  const m = MEMBRES[String(n).replace(/^Membre exotique : /, '')];
  return m && /^Membre exotique : /.test(n) ? { n, talent: 'Corps à corps', melee: true, prec: m[0], puis: m[1], q: m[2], note: m[3] } : null;
}
// Arts martiaux : attaque à mains nues permanente, et une option payée au moment du jet
function artsWeapon(c) {
  const p = powBest(c, 'Arts martiaux'); if (!p) return null; const n = R.lvlInt(p.r);
  return { n: 'Arts martiaux', talent: 'Corps à corps', melee: true, prec: half(n, true), puis: 1, q: 'Non-létal', opts: [
    { k: 'mult', n: 'Déferlement', pp: 2, txt: 'Multiple : 2 coups sur un double, 3 sur un triple (+4 par coup supplémentaire)' },
    { k: 'imp', n: 'Imparable', pp: 3, txt: `Le défenseur a −${n} colonne(s) à sa Défense` },
    { k: 'mort', n: 'Mortelle', pp: 1, txt: 'L’attaque n’est plus non-létale' },
    { k: 'para', n: 'Paralysante', pp: 2, txt: 'Si le coup ferait au moins une BG : cible paralysée 1d6 secondes au lieu d’être blessée. Sinon, aucun effet' }] };
}
// Pouvoir d'attaque physique : précision et puissance lues dans ses qualités. Le niveau est celui du pouvoir,
// ou du talent s'il est meilleur : Tir à distance (p. 39), Corps à corps en lutte, où la Force s'ajoute aux dégâts
function powWeapon(p) {
  const m = String(R.powerDef(p.n)?.q || '').match(/^(.*?)attaque [^(]*\(précision ([+-]?\d+), puissance (niveau\+(\d+)|variable)\)(.*)$/);
  if (!m || !p.r) return null;
  const q = (m[1] + m[5]).split(/,\s*(?![^(]*\))/).map((x) => x.trim()).filter(Boolean).join(', ');
  const lutte = /portée lutte/.test(q); const n = R.lvlInt(p.r);
  return { n: p.n, pow: true, r: p.r, melee: lutte, talent: lutte ? 'Corps à corps' : /portée nulle/.test(q) ? '' : 'Tir', prec: +m[2], puis: m[4] ? n + +m[4] : 0, variable: !m[4], q };
}
// La Télékinésie se paie 2 PP par attaque (règles p. 79) ; elle et le Feu de Prométhée ont aussi un effet qui dure
const attCost = (n) => (n === 'Télékinésie' ? 2 : powCost(n));
const POW_DEUX = { 'Télékinésie': 'Activer', 'Feu de Prométhée': 'Embraser une arme' };
// Effet d'un pouvoir qui dure, null s'il est instantané. Sans effet chiffré : son résumé sert de rappel
function powFx(n, r) {
  if (!POW_DEUX[n] && powWeapon({ n, r })) return null;
  if (POW_FX[n]) return POW_FX[n](R.lvlInt(r));
  const arme = membreWeapon(n); if (arme) return { arme };
  const d = R.powerDef(n); const par = d?.parent ? R.powerDef(d.parent) : null; const act = d?.act || par?.act || '';
  return /^constant|\d PP (par|pour) /.test(act) ? { note: d.s || par?.s || '' } : null;
}
// Effets laissés par un talent (p. 37-38 et 48) : col = colonnes à la prochaine attaque
const TAL_FX = {
  'Humour': { col: 2, once: true },
  'Intimidation': { note: 'l’adversaire intimidé a −4 colonnes à sa prochaine attaque contre toi : préviens le MJ' },
  'Lutte': { note: 'agrippés l’un à l’autre : ni arme de contact ni arme à feu, les pouvoirs restent libres ; Corps à corps remplace la Défense entre vous' },
  'Adversaire immobilisé': { note: 'jusqu’à la fin du prochain tour : il ne peut pas agir, et sa Défense est divisée par deux contre tes alliés' },
};
const SCOPE_TXT = { tout: 'toutes les attaques', all: 'toutes les armes', contact: 'armes de contact', mains: 'mains nues' };
// Un talisman peut doubler un pouvoir du personnage : le meilleur niveau compte
const powBest = (c, n) => c.pouvoirs.filter((x) => x.n === n).sort((a, b) => b.r - a.r)[0];
// Effets en cours du personnage : pouvoirs activés qui ont un effet connu
function activeFx(c) {
  return (c.effets || []).map((e) => {
    if (e.tal) return TAL_FX[e.n] ? { n: e.n, tal: true, ...TAL_FX[e.n] } : null;
    const p = powBest(c, e.n); const f = p && powFx(e.n, p.r);
    return f ? { n: e.n, ...f } : null;
  }).filter(Boolean);
}
const powActif = (c, n) => activeFx(c).some((f) => !f.tal && f.n === n);
const membresOut = (c) => activeFx(c).filter((f) => f.arme).map((f) => f.arme);
// Personnage « en jeu » : caractéristiques relevées par les Augmentations. Ne sert qu'à lire des niveaux ;
// les valeurs annexes et la progression se calculent toujours sur la fiche d'origine
function enJeu(c) {
  const l = activeFx(c).filter((f) => f.car); if (!l.length) return c;
  const car = { ...c.car };
  for (const f of l) car[f.car] = (f.car === 'fo' ? Math.max(car.fo, R.carEff(c, 'fo')) : car[f.car]) + f.rangs;
  return { ...c, car };
}
const talJ = (c, n) => R.talentLevel(enJeu(c), n);
const speJ = (c, n) => R.talentSpe(enJeu(c), n);
// Rangs de Force : Furie et Forme de combat s'ajoutent à la Force, mais pas à ses talents
const rangsFo = (f) => (f.force || 0) + (f.car === 'fo' ? f.rangs : 0);
const carJ = (c, k) => R.carEff(enJeu(c), k) + (k === 'fo' ? activeFx(c).reduce((t, f) => t + (f.force || 0), 0) : 0);
const effFo = (c) => R.lvlInt(carJ(c, 'fo')); // niveau de Force ajouté aux dégâts au contact
function weaponFx(c, w) {
  const ok = (sc) => sc === 'tout' || (!w.pow && (sc === 'all' || (sc === 'contact' && w.melee) || (sc === 'mains' && w.talent === 'Corps à corps')));
  const list = activeFx(c).filter((f) => (f.prec || f.puis) && ok(f.scope));
  const force = w.melee ? activeFx(c).filter(rangsFo).map((f) => ({ n: f.n, force: rangsFo(f) })) : [];
  return { prec: list.reduce((t, f) => t + (f.prec || 0), 0), puis: list.reduce((t, f) => t + (f.puis || 0), 0), list, force };
}
const defFx = (c) => activeFx(c).filter((f) => f.def).map((f) => ({ n: f.n, v: f.def, once: !!f.once }));
// Bonus de pouvoirs applicables à un jet ; ceux qui dépendent de la situation (« si ») attendent d'être cochés
function bonFx(c, keys = []) {
  const perm = (c.pouvoirs || []).filter((p) => PERM_FX[p.n]).map((p) => ({ n: p.n, bon: PERM_FX[p.n](R.lvlInt(p.r)) }));
  return [...activeFx(c), ...perm].flatMap((f) => (f.bon || []).filter((b) => b.t === '*' || keys.includes(b.t))
    .map((b) => ({ n: f.n, v: b.v, si: b.si, once: !!f.once, apres: f.apres, txt: `${sgn(b.v)} colonne(s)` })));
}
const bonSur = (c, k) => bonFx(c, [k]).filter((f) => !f.si).reduce((t, f) => t + f.v, 0); // bonus acquis d'office
const defAll = (c) => [...defFx(c).map((f) => ({ ...f, txt: `Défense ${sgn(f.v)}${f.once ? ' (ce jet)' : ''}` })), ...bonFx(c, ['Défense'])];
const talRollFx = (c, k) => (k === 'Défense' ? defAll(c) : [...relFx(c, k), ...bonFx(c, [k])]);
const colFx = (c) => activeFx(c).filter((f) => f.col).map((f) => ({ n: f.n, v: f.col, once: !!f.once, txt: `${sgn(f.col)} colonnes (cette attaque)` }));
const protFx = (c) => activeFx(c).filter((f) => f.prot);
function bonTxt(f) {
  const nom = (t) => (t === '*' ? 'un jet' : t === 'att' ? 'attaques' : t.startsWith('car:') ? R.CARACS.find((k) => k.k === t.slice(4)).n : t);
  const by = new Map(); // mêmes valeur et condition : une seule mention
  for (const b of f.bon || []) { const k = b.v + '|' + (b.si || ''); by.set(k, [...(by.get(k) || []), b]); }
  return [...by.values()].map((l) => `${l.length > 4 ? 'talents intellectuels' : l.map((b) => nom(b.t)).join(', ')} ${sgn(l[0].v)} col.${l[0].si ? ` (${l[0].si})` : ''}`).join(' · ');
}
function fxText(f) {
  return [f.car ? `${R.CARACS.find((k) => k.k === f.car).n} +${f.rangs} rang(s), talents associés compris` : '',
    f.arme ? `précision ${sgn(f.arme.prec)}, puissance ${sgn(f.arme.puis)}${f.arme.q ? ` (${f.arme.q})` : ''} : à utiliser dans Attaques, onglet Combat` : '', f.prot ? `protection +${f.prot} (${f.vs})` : '', f.force ? `Force +${f.force} rang(s)` : '',
    f.def ? `Défense ${sgn(f.def)} col.${f.once ? ' au prochain jet' : ''}` : '', f.prec ? `précision +${f.prec}` : '',
    f.puis ? `puissance +${f.puis} (${SCOPE_TXT[f.scope]})` : '', f.col ? `+${f.col} colonnes à la prochaine attaque` : '', bonTxt(f), f.touche ? `qui te touche : niveau de dommage ${f.touche}` : '', f.adv ? `adversaires : ${f.adv}` : '', f.note || ''].filter(Boolean).join(' · ');
}
// Effets en cours, avec Renouveler et Arrêter : carte État du Combat, Fiche et Pouvoirs
const powCost = (n) => { const d = R.powerDef(n) || {}; return ppCostOf(d.act || R.powerDef(d.parent)?.act); };
const offBtn = (f, lab = 'Arrêter') => `<button class="btn sm ghost" data-act="fx-off" data-key="${esc(f.n)}">${f.arme ? 'Rentrer · 1 PP' : lab}</button>`;
function fxBox(c, etats = []) {
  const cache = couvert(c) ? infiltre(c).pouvoir : null; const fx = activeFx(c).filter((f) => f.n !== cache);
  if (!fx.length && !etats.length) return '';
  return `<div class="fx-box">
      ${etats.map((e) => `<span class="pill" style="background:var(--red)">${esc(e)}</span>`).join(' ')}
      ${fx.map((f) => { const i = c.pouvoirs.findIndex((x) => x.n === f.n); const d = R.powerDef(f.n) || {}; const pp = powCost(f.n);
        return `<div class="fx-row"><div class="tn"><b>✦ ${esc(f.n)}</b><br><small>${esc(fxText(f))}${d.act && !f.arme ? ` · <span class="muted">${esc(d.act)}</span>` : ''}</small></div>
          ${f.once || f.tal || f.arme || f.fixe || !pp ? '' : `<button class="btn sm" data-act="pow-use" data-i="${i}" title="Repayer le coût pour prolonger">Renouveler · ${pp} PP</button>`}
          ${offBtn(f)}</div>`; }).join('')}
    </div>`;
}
// Bouton d'un pouvoir dans une liste : Activer, ou Renouveler / Rentrer s'il est déjà actif
function powBtn(c, p, i, pp) {
  if (R.typeOf(c).nopp || !pp) return '';
  const on = activeFx(c).find((f) => !f.tal && f.n === p.n);
  const att = powWeapon(p) ? `<button class="btn sm pri" data-act="pow-att" data-i="${i}" title="Dépense les PP et lance l'attaque">Attaquer · ${attCost(p.n)} PP</button>` : '';
  if (att && !POW_DEUX[p.n]) return att;
  if (on?.arme || on?.once || on?.fixe) return offBtn(on);
  return `${att}<button class="btn sm ${att ? '' : 'pri'}" data-act="pow-use" data-i="${i}" title="Dépense les PP (et lance le test si le pouvoir en demande un)">${on ? 'Renouveler' : POW_DEUX[p.n] || 'Activer'} · ${pp} PP</button>`;
}
const powStats = (c, p) => { const w = powWeapon(p); return w ? `niveau ${L(weaponLevel(c, w))} · précision ${sgn(w.prec)} · puissance ${w.variable ? 'selon la blessure' : sgn(w.puis)}${w.melee ? ` + Force ${effFo(c)}` : ''}` : ''; };
// Pouvoirs qui demandent un test du personnage quand il les active. Les autres mots « test » d'une description
// concernent la cible, ou un cas particulier : le bouton Test reste là pour ça
const SANS_TEST = ['Adhérence', 'Aura d\'inattention', 'Champ de force', 'Déguisement superficiel', 'Déphasage', 'Excavation'];
function powTest(n) {
  const d = R.powerDef(n) || {}; const par = d.parent ? R.powerDef(d.parent) : null;
  if (n === 'Parasite intellectuel') return false; // attaque mentale, mais non résistée
  if (/attaque/.test(d.q || par?.q || '')) return true;
  return !SANS_TEST.includes(n) && (['Hystérie collective', 'Transfert de blessures'].includes(n) || /tests? (standard |opposé )?de pou[vs]oir|test standard (réussi|d'une)|test résisté par/i.test(d.d || par?.d || ''));
}
const actifTag = (c, n) => (powActif(c, n) ? ' <span class="badge actif">actif</span>' : '');
// ---- Talents utiles en combat (livre de base p. 37-48) ----
const hasFx = (c, n) => (c.effets || []).some((e) => e.n === n);
const canSelfHeal = (c) => R.typeOf(c).camp !== 'neutre' || ['paien', 'renegat_a', 'renegat_d'].includes(c.type);
const TAL_COMBAT = {
  Humour: 'Résisté par la Volonté. Avant le combat : surprise. Pendant : +2 colonnes sur une attaque, une fois par combat.',
  Intimidation: 'Avec une attaque impressionnante et réussie. Résisté par la Volonté : l’adversaire a −4 à sa prochaine attaque contre toi.',
  'Médecine': 'Connaître la gravité d’une blessure, soigner un blessé, refermer ses propres blessures en une minute (créatures surnaturelles).',
  'Corps à corps': 'Lutte : une attaque réussie agrippe l’adversaire, les deux mains libres de préférence. Pendant la lutte, une attaque de lutte réussie permet aussi de se libérer.',
  'Discrétion': 'Tendre une embuscade : opposé à la Perception des victimes, avec le niveau du moins discret du groupe.',
  Acrobatie: 'Se rétablir quand on est projeté, pour ne pas se blesser en retombant.',
  'Athlétisme': 'Poursuivre ou fuir. Agir en même temps : −1 à −4 colonnes selon le MJ.',
};
function renderCombatTalents(c) {
  const lutte = hasFx(c, 'Lutte'); const immo = hasFx(c, 'Adversaire immobilisé');
  const btn = (k, label, cls = '') => `<button class="btn sm ${cls}" data-act="tal-cb" data-key="${k}">${label}</button>`;
  const open = c.blessures.map((b, i) => ({ b, i })).filter(({ b }) => b.ouverte);
  const rows = [
    c.tal.Humour ? ['Humour', c.humourCb ? 'bonus déjà utilisé' : '',
      (c.humourCb ? '' : btn('humour', 'Déconcentrer', 'pri')) + btn('peur', 'Contre la peur')] : null,
    ['Intimidation', '', btn('intimider', 'Intimider', 'pri')],
    ['Médecine', '',
      (canSelfHeal(c) ? open.map(({ b, i }) => `<button class="btn sm pri" data-act="close-med" data-i="${i}">Refermer ${b.g}</button>`).join('') : '') + btn('diag', 'Diagnostiquer') + btn('soigner', 'Soigner quelqu’un')],
    ['Corps à corps', lutte ? 'lutte en cours' : '',
      lutte ? btn('lutte', 'Lutter / se libérer', 'pri') + btn('tomber', 'Faire tomber') + btn('deplacer', 'Déplacer') + btn('immobiliser', 'Immobiliser') + btn('mordre', 'Mordre') + (immo ? btn('etrangler', 'Étrangler') : '')
        : btn('lutte', 'Agripper', 'pri') + btn('agrippe', 'On m’agrippe')],
    ['Discrétion', '', btn('embuscade', 'Embuscade')],
    ['Acrobatie', '', btn('retablir', 'Se rétablir')],
    ['Athlétisme', '', btn('poursuite', 'Poursuite')],
  ].filter(Boolean);
  const reset = c.humourCb || (c.effets || []).some((e) => e.tal);
  return `<section class="card">
    <h2>Talents en combat ${reset ? '<span class="tag"><button class="btn sm" data-act="tal-cb" data-key="nouveau">Nouveau combat</button></span>' : ''}</h2>
    ${rows.map(([n, txt, bs]) => { const d = R.talentDef(n);
      return `<div class="trow tal-cb"><div class="tn"><b>${n}</b>${talInfoBtn(n)} <span class="muted">${L(talJ(c, n))}</span>${!d.inne && !(+c.tal[n]?.r) ? '<span class="novice">novice</span>' : ''}${txt ? ` <small>${txt}</small>` : ''}</div>
        <div class="row">${bs}</div></div>`; }).join('')}
  </section>`;
}
// Attaque à mains nues de la table du livre, comme une arme de Corps à corps
const bareNames = () => R.ARMES.find(([g]) => g === 'Mains nues')[1].map(([n]) => n);
// Attaques de la table 20 qui demandent un objet : proposées s'il est dans l'équipement du Sac (ou sur l'armure portée)
const BARE_GEAR = {
  'Coup de poing (poing américain)': ['Poing américain', /poings? americain/],
  'Coup de pied (botte ferrée)': ['Bottes ferrées', /bottes? ferree/],
  'Coup de boule (casque)': ['Casque', /casque(?! audio)|heaume/],
};
const hasGear = (c, re) => (c.sac || []).some((x) => (x.nb ?? 1) > 0 && re.test(norm(x.n))) || (c.armures || []).some((x) => x.portee !== false && re.test(norm(x.n)));
const bareFor = (c) => bareNames().filter((n) => !BARE_GEAR[n] || hasGear(c, BARE_GEAR[n][1]));
const BARE_NOTE = { Morsure: 'après avoir agrippé l’adversaire', 'Étranglement': 'sur un adversaire immobilisé' };
// Anciennes fiches : ces attaques pouvaient être ajoutées comme des armes ; elles ne sont plus montrées avec elles
const isBare = (w) => w.talent === 'Corps à corps' && bareNames().includes(w.n);
function bareWeapon(n) {
  const [, prec, puis, q] = R.ARMES.find(([g]) => g === 'Mains nues')[1].find(([x]) => x === n);
  return { n, talent: 'Corps à corps', melee: true, prec, puis, q };
}
// Attaque naturelle : membre exotique ou mains nues
const natWeapon = (n, c) => (n === 'Arts martiaux' ? artsWeapon(c) : membreWeapon(n) || bareWeapon(n));
const naturels = (c) => [artsWeapon(c), ...membresOut(c)].filter(Boolean);
// Jets de ces talents. Le bouton « talfx » du résultat active l'effet une fois que la cible n'a pas résisté
function combatTalent(c, k) {
  const lvl = (n) => talJ(c, n);
  const fxBtn = (n, label) => `<br><button class="btn sm pri" style="margin-top:8px" data-ract="talfx" data-v="${esc(n)}">${label}</button>`;
  const resist = (res) => `La cible teste sa Volonté : elle résiste si elle réussit avec une MR supérieure à <b>${res.mr}</b>.`;
  const hint = 'Test résisté : la cible fait ensuite un test de Volonté, à comparer à ta MR.';
  const force = carJ(c, 'fo');
  const mains = (n, extra) => attackRoll(c, bareWeapon(n), undefined, extra);
  switch (k) {
    case 'humour': return openRoll({ label: 'Humour', r: lvl('Humour'), kind: 'resiste', hint,
      after: (res) => `${resist(res)}<br>Avant le combat, elle est prise par surprise. Pendant le combat :${fxBtn('Humour', 'Elle craque : +2 à ma prochaine attaque')}` });
    case 'peur': return openRoll({ label: 'Humour : dédramatiser', r: lvl('Humour'), after: () => 'La tension retombe : nouveau test de résistance contre la peur.' });
    case 'intimider': return openRoll({ label: 'Intimidation', r: lvl('Intimidation'), kind: 'resiste', hint,
      after: (res) => `${resist(res)}${fxBtn('Intimidation', 'Elle est intimidée')}` });
    case 'diag': return openRoll({ label: 'Médecine : diagnostiquer', r: lvl('Médecine'), after: () => 'Tu connais la gravité de la blessure, et une éventuelle hémorragie.' });
    case 'soigner': return openRoll({ label: 'Médecine : soigner', r: lvl('Médecine'),
      after: () => 'Soins adéquats. Pour un humain de Force 2, la blessure se referme en 2 jours (BL), 1 semaine (BG), 1 mois (BF) ; moitié moins par niveau de Force en plus, le double par niveau en moins.' });
    case 'lutte': return mains('Lutte', () => (hasFx(c, 'Lutte')
      ? '<br><button class="btn sm" style="margin-top:8px" data-ract="talfx" data-v="">Le coup porte : je me libère</button>' : fxBtn('Lutte', 'Le coup porte : adversaire agrippé')));
    case 'mordre': return mains('Morsure');
    case 'etrangler': return mains('Étranglement');
    case 'agrippe': return talentFx(c, 'Lutte');
    case 'tomber': return openRoll({ label: 'Faire tomber : Agilité', r: carJ(c, 'ag'), opp: true, after: () => 'L’adversaire tombe.' });
    case 'deplacer': return openRoll({ label: 'Déplacer : Force', r: force, opp: true, after: () => 'Tu déplaces l’adversaire.' });
    case 'immobiliser': return openRoll({ label: 'Immobiliser : Force', r: force, opp: true, after: () => `Au prochain tour, il ne peut pas agir. Tu peux l’étrangler ou le projeter.${fxBtn('Adversaire immobilisé', 'Adversaire immobilisé')}` });
    case 'embuscade': return openRoll({ label: 'Embuscade : Discrétion', r: lvl('Discrétion'), opp: true, fx: bonFx(c, ['Discrétion']),
      after: () => 'Embuscade réussie : un tour gratuit. Au deuxième tour, seules les victimes qui réussissent un test d’Agilité Difficile peuvent agir.' });
    case 'retablir': return openRoll({ label: 'Se rétablir : Acrobatie', r: lvl('Acrobatie'), after: () => 'Tu retombes sans te blesser.' });
    case 'poursuite': return openRoll({ label: 'Poursuite : Athlétisme', r: lvl('Athlétisme') });
    case 'nouveau': c.effets = (c.effets || []).filter((e) => !e.tal); delete c.humourCb; return commit();
  }
}
// Active l'effet d'un talent (n vide : fin de la lutte)
function talentFx(c, n) {
  c.effets = (c.effets || []).filter((e) => (n ? e.n !== n : !['Lutte', 'Adversaire immobilisé'].includes(e.n)));
  if (n) c.effets.push({ n, tal: true, at: Date.now() });
  if (n === 'Humour') c.humourCb = true;
  commit(); toast(n ? `${n} : effet actif` : 'Lutte terminée');
}
// Une ligne « ✦ effet » dans une carte
const fxLine = (items) => (items.length ? `<div class="fx-line">${items.map((x) => `<span>✦ ${x}</span>`).join('')}</div>` : '');
// Pouvoirs utiles en combat : attaques physiques, attaques qui blessent, pouvoirs de protection ou de bonus au combat
const COMBAT_POW = /^(armure corporelle|arme exaltée|art de combat|art de la parade|arts martiaux|augmentation d'agilité|augmentation de force|aura de courage|champ de force|champ électrique|champ magnétique|colère divine|conversion physique|couche de glace|cri de guerre|douleur|élastique|esquive acrobatique|éventration|feu prométhéen|forme de combat|frappe ultime|fureur guerrière|furie|graisse|guérison|juste-lame|maîtrise martiale|maladie|membre blindé|membre exotique|némésis|peau acide|poison|rebond|régénération|sacrifice ultime|supériorité martiale|tourbillon de feu|transfert de blessures|vitesse|volonté supra-normale)/i;
function isCombatPower(name) {
  if (COMBAT_POW.test(name)) return true;
  const d = R.powerDef(name) || {}; const par = d.parent ? R.powerDef(d.parent) : null;
  const q = d.q || par?.q || ''; const txt = d.s || par?.s || '';
  return /attaque physique/i.test(q) || (/attaque/i.test(q) && /(dégât|dommage|bless|brûl|électrocut|frapp|\bPF\b)/i.test(txt));
}
// ================= Sac : armes, armures et boucliers, équipement, possessions =================
function renderSac(c) {
  c.sac ||= [];
  const fo = effFo(c);
  const prot = c.armures.filter((x) => x.portee !== false && !/bouclier/i.test(x.n + x.q)).reduce((t, x) => t + (+x.p || 0), 0);
  const weapons = c.armes.map((w, i) => isBare(w) ? '' : `<div class="trow ${w.main === false ? 'stowed' : ''}">
      <div class="tn"><b>${esc(w.n)}</b><br><small>${esc(w.talent)}${w.spe ? ' (' + esc(w.spe) + ')' : ''} ${L(weaponLevel(c, w))} · précision ${sgn(+w.prec || 0)} · puissance ${sgn(+w.puis || 0)}${w.melee ? ` + Force ${fo}` : ''}${w.q ? ' · ' + esc(w.q) : ''}</small></div>
      <button class="btn sm ${w.main === false ? '' : 'dark'}" data-act="weapon-hand" data-i="${i}" title="Les armes en main apparaissent dans l'onglet Combat">${magState(w, w.main !== false) || (w.main === false ? 'Rangée' : 'En main')}</button>
      <button class="ibtn" style="width:32px;height:32px" data-act="weapon-del" data-i="${i}" title="Retirer">${icon('trash')}</button>
    </div>`).join('');
  const armors = c.armures.map((x, i) => `<div class="trow ${x.portee === false ? 'stowed' : ''}"><div class="tn"><b>${esc(x.n)}</b><br><small>protection ${x.p}${x.q ? ' · ' + esc(x.q) : ''}${x.fmin ? ' · Force min. ' + esc(x.fmin) : ''}</small></div>
      <button class="btn sm ${x.portee === false ? '' : 'dark'}" data-act="armor-toggle" data-i="${i}">${magState(x, x.portee !== false) || (x.portee === false ? 'Rangée' : 'Portée')}</button>
      <button class="ibtn" style="width:32px;height:32px" data-act="armor-del" data-i="${i}" title="Retirer">${icon('trash')}</button></div>`).join('');
  const items = c.sac.map((it, i) => `<div class="trow sac-item">
      <input class="inp" value="${esc(it.n)}" data-sac="${i}" aria-label="Objet">
      <span class="stepper"><button data-act="sac-nb" data-i="${i}" data-v="-1">–</button><b>${it.nb ?? 1}</b><button data-act="sac-nb" data-i="${i}" data-v="1">+</button></span>
      <button class="ibtn" style="width:32px;height:32px" data-act="sac-del" data-i="${i}" title="Retirer">${icon('trash')}</button></div>`).join('');
  return cols2([`
  <section class="card">
    <h2>Armes <span class="tag">${c.armes.filter((w) => w.main !== false && !isBare(w)).length} en main</span></h2>
    ${weapons || '<div class="empty">Aucune arme</div>'}
    <div class="row" style="margin-top:8px"><button class="btn" data-act="weapon-add">${icon('plus')} Arme</button></div>
    ${rappel('armes', `Les armes <b>en main</b> sont proposées dans l'onglet Combat pour attaquer ; les autres restent rangées ici.`, 'Aide')}
  </section>`, `
  <section class="card">
    <h2>Armures et boucliers <span class="tag">protection portée : ${prot}</span></h2>
    ${armors || '<div class="empty">Aucune</div>'}
    <div class="row" style="margin-top:8px"><button class="btn" data-act="armor-add">${icon('plus')} Armure ou bouclier</button></div>
    ${rappel('armures', `Les protections <b>portées</b> sont retirées des dégâts dans l'onglet Combat. Force minimale non atteinte : −2 colonnes à toutes les actions physiques.`)}
  </section>`, `
  <section class="card">
    <h2>Équipement</h2>
    ${items || '<div class="empty">Sac vide</div>'}
    <div class="row" style="margin-top:8px"><input class="inp" id="sac-new" placeholder="Téléphone, crucifix, lampe torche…" style="flex:1;min-width:160px"><button class="btn" data-act="sac-add">${icon('plus')} Ajouter</button></div>
    ${Object.values(BARE_GEAR).some(([, re]) => !hasGear(c, re)) ? `<div class="row" style="margin-top:8px"><span class="small muted">Pour le corps à corps :</span>${Object.values(BARE_GEAR).filter(([, re]) => !hasGear(c, re)).map(([n]) => `<button class="btn sm" data-act="sac-gear" data-v="${n}">${icon('plus')} ${n}</button>`).join('')}</div>` : ''}
  </section>${renderMagie(c)}`, `
  ${renderServants(c)}<section class="card">
    <h2>Possessions</h2>
    <div class="grid" data-form="id">${F.area('possessions', 'Biens, planques, contacts, ressources', c.possessions)}</div>
  </section>`], [2, 3]);
}
// ---- Récompenses de l'administration : objets magiques, armes invoquées, serviteurs (recompenses.js) ----
const relFx = (c, tal) => (R.porteRel(c, 'diademe') && RW.DIADEME.includes(tal) ? [{ n: 'Diadème de persuasion', v: 4 }] : []);
const crucifixFx = (c, d) => (R.porteRel(c, 'crucifix') && d?.nat === 'spirituel' ? [{ n: 'Crucifix d’exorcisme', txt: 'pour une attaque spirituelle contre un démon, ajoute +4 dans Ajustements' }] : []);
// Arme ou armure sur sa marche intermédiaire : on paie en PP pour l'invoquer, puis chaque minute (table 29)
const magState = (x, on) => (x.mag && !x.mag.perm ? (on ? 'Renvoyer' : `Invoquer · ${RW.ppInvoc(x.mag.pa)} PP`) : '');
const magKeep = (k, x, i) => `<button class="btn sm" data-act="mag-keep" data-k="${k}" data-i="${i}" title="Garder une minute de plus">+1 min · ${RW.ppInvoc(x.mag.pa)} PP</button><button class="btn sm ghost" data-act="${k === 'arme' ? 'weapon-hand' : 'armor-toggle'}" data-i="${i}">Renvoyer</button>`;
function magCalls(c, k) {
  return (k === 'arme' ? c.armes : c.armures).map((x, i) => (x.mag && !x.mag.perm && (k === 'arme' ? x.main : x.portee) === false ? `<div class="trow"><div class="tn"><b>${esc(x.n)}</b><br><small>${k === 'arme' ? `précision ${sgn(x.prec)} · puissance ${sgn(x.puis)}` : `protection ${x.p}`} · à invoquer</small></div>
    <button class="btn sm pri" data-act="${k === 'arme' ? 'weapon-hand' : 'armor-toggle'}" data-i="${i}">${magState(x, false)}</button></div>` : '')).join('');
}
function magPay(c, x) {
  const n = RW.ppInvoc(x.mag.pa);
  if (!RW.payPP(c, n)) { toast(`Il faut ${n} PP`); return false; }
  toast(`${x.n} : –${n} PP pour une minute (reste ${c.ppCur})`); return true;
}
function renderMagie(c) {
  const tal = c.pouvoirs.map((p, i) => ({ p, i })).filter(({ p }) => p.tal); const l = c.magie || [];
  if (!tal.length && !l.length) return '';
  return `<section class="card"><h2>Objets magiques</h2>
    ${l.map((o, i) => `<div class="trow"><div class="tn"><b>${esc(o.n)}</b>${o.rel === 'perle' ? ` <span class="badge">${o.pp ? o.pp + ' PP' : 'ternie'}</span>` : ''}<br><small>${esc(o.d)}</small></div>
      <button class="btn sm ${o.porte ? 'dark' : ''}" data-act="mag-porte" data-i="${i}">${o.porte ? 'Porté' : 'Rangé'}</button>
      <button class="ibtn" style="width:32px;height:32px" data-act="mag-del" data-i="${i}" title="Retirer">${icon('trash')}</button></div>`).join('')}
    ${tal.map(({ p, i }) => `<div class="trow"><div class="tn"><b>Talisman : ${esc(p.n)}</b> <span class="muted">${L(p.r)}</span><br><small>S'active dans l'onglet Pouvoirs, avec tes PP.</small></div>
      <button class="ibtn" style="width:32px;height:32px" data-act="pow-del" data-i="${i}" title="Retirer">${icon('trash')}</button></div>`).join('')}
    ${rappel('magie', 'Un objet <b>porté</b> agit tout seul : seuils de blessure, Force, bonus aux jets. La perle portée paie tes PP en premier, sauf pour un talisman.', 'Aide')}
  </section>`;
}
const servNpc = (s) => { const b = RW.servantDef(s.t)?.best; return b ? BOOK.find((x) => x.id === 'livre-' + b) : null; };
function renderServants(c, mj = '') {
  const l = c.servants || []; if (!l.length) return '';
  return `<section class="card"><h2>Serviteurs et troupes</h2>${l.map((s, i) => { const d = RW.servantDef(s.t) || {}; const n = servNpc(s);
    return `<div class="trow"><div class="tn"><b>${esc(s.n)}</b><br><small>${s.n === d.n ? '' : esc(d.n || '') + ' · '}${esc(d.d || '')}${mj && s.max > 1 ? ` · ${s.nb} / ${s.max}` : ''}</small></div>
      ${s.max > 1 && !mj ? `<span class="stepper"><button data-act="serv-nb" data-i="${i}" data-v="-1">–</button><b>${s.nb}/${s.max}</b><button data-act="serv-nb" data-i="${i}" data-v="1">+</button></span>` : ''}
      ${n ? `<button class="btn sm" data-act="${mj ? 'mj-serv' : 'serv'}" data-i="${i}" data-id="${esc(mj)}">Fiche</button>` : ''}
      ${mj ? '' : `<button class="ibtn" style="width:32px;height:32px" data-act="serv-del" data-i="${i}" title="Retirer">${icon('trash')}</button>`}</div>`; }).join('')}</section>`;
}
// Fiche d'un serviteur : caractéristiques du livre (bestiaire), jets, et suivi des PF pour un serviteur seul
function servDialog(c, s, ro = false) {
  const n = servNpc(s); const st = npcStats(n); const seul = s.max === 1;
  s.pf ??= st.pf; s.pp ??= st.pp; s.bl ||= [];
  const ch = npcChar(n, seul ? s.bl : []); const u = { label: s.n, bl: ch.blessures };
  const pill = (lab, r, k) => `<button class="pill light" data-sv="${k}">${lab} <b>${L(r)}</b></button>`;
  const save = () => { if (!ro) commit(); };
  const draw = () => {
    const pm = (k) => (ro ? '' : `<span class="stepper"><button data-sv="${k}" data-v="-1">–</button><button data-sv="${k}" data-v="1">+</button></span>`);
    dialog(esc(s.n), `<p class="small muted" style="margin-top:0">${esc(n.nom)}${s.max > 1 ? ` · effectif ${s.nb} / ${s.max}` : ''}</p>
      ${ro ? '' : `<div class="field"><label for="sv-n">Nom</label><input id="sv-n" maxlength="60" value="${esc(s.n)}"></div>`}
      ${seul ? `<div class="tracker" style="margin-top:8px"><span class="lab">PF</span>${bar(s.pf, st.pf, 'pf')}${pm('pf')}</div>${st.pp ? `<div class="tracker" style="margin-top:6px"><span class="lab">PP</span>${bar(s.pp, st.pp)}${pm('pp')}</div>` : ''}` : `<p class="small">Chacun : ${st.pf} PF, ${st.pp} PP.</p>`}
      <div class="annexes">${n.armes.map((w, i) => `<button class="btn sm pri" data-sv="att" data-v="${i}">${icon('sword')} ${esc(w.n)} ${L(w.att)}</button>`).join('')}${pill('Défense', n.def, 'def')}</div>
      <div class="annexes">${R.CARACS.map((k) => pill(k.k === 'foi' && R.usesChance(ch) ? 'Ch' : k.ab, n.car[k.k], k.k)).join('')}</div>
      <div class="annexes"><span class="pill light">BL <b>${st.bl}</b> BG <b>${st.bg}</b> BF <b>${st.bf}</b> MS <b>${st.ms}</b></span></div>
      ${s.bl.map((b, i) => `<div class="wound"><span class="g ${b.g}">${b.g}</span><div class="tn">${R.BLESSURES[b.g].n} <small class="muted">${esc(b.note || '')}</small></div>${ro ? '' : `<button class="btn sm" data-sv="heal" data-v="${i}">Guérie</button>`}</div>`).join('')}
      ${n.pouvoirs.length ? `<p class="small"><b>Pouvoirs</b> : ${esc(n.pouvoirs.map((p) => p.n + (p.r ? ' ' + L(p.r) : '')).join(', '))}</p>` : ''}
      <p class="small"><b>Talents</b> : ${esc(n.talents)}</p><p class="small muted" style="white-space:pre-line">${esc(n.notes)}</p>`,
    `${seul && !ro ? '<button class="btn" data-sv="hit">Encaisser un coup</button>' : ''}<button class="btn pri" data-dact="close">Fermer</button>`);
    const nm = dlg.querySelector('#sv-n'); if (nm) nm.onchange = () => { s.n = nm.value.trim() || s.n; u.label = s.n; save(); };
    dlg.querySelectorAll('[data-sv]').forEach((b) => { b.onclick = () => {
      const k = b.dataset.sv; const v = +b.dataset.v;
      if (k === 'pf' || k === 'pp') { s[k] = Math.max(k === 'pp' ? 0 : -9, Math.min(st[k], s[k] + v)); save(); return draw(); }
      if (k === 'heal') { const [w] = s.bl.splice(v, 1); s.pf = Math.min(st.pf, s.pf + R.BLESSURES[w.g].pf); save(); return draw(); }
      if (k === 'hit') { const t = { label: s.n, bl: s.bl, pf: s.pf }; return lvHit(null, null, t, n, () => { s.pf = t.pf; save(); }); }
      if (k === 'att') return npcAttack(u, n, n.armes[v]);
      if (k === 'def') return openRoll({ label: `${s.n} — Défense`, r: n.def, char: ch, kind: 'defense', after: (res) => `MR de défense <b>${res.mr}</b> à retrancher à celle de l'attaquant.` });
      return openRoll({ label: `${s.n} — ${R.caracName(ch, k)}`, r: n.car[k], char: ch });
    }; });
  };
  draw();
}
function weaponLevel(c, w) {
  if (w.pow) { // pouvoir d'attaque : son niveau, ou celui du talent s'il est meilleur (la spécialité peut être le pouvoir lui-même)
    if (!w.talent || !c.tal) return w.r;
    const sg = (x) => norm(x).replace(/s\b/g, ''); const spe = c.tal[w.talent]?.spe;
    return Math.max(w.r, spe && sg(spe) === sg(w.n) ? speJ(c, w.talent) : talJ(c, w.talent));
  }
  if (w.talent === 'Combat' || w.talent === 'Tir') {
    const t = c.tal[w.talent];
    if (t && t.spe && w.spe && norm(t.spe) === norm(w.spe)) return speJ(c, w.talent);
    if (w.talent === 'Tir' && w.pouvoir) { const p = c.pouvoirs.find((x) => x.n === w.pouvoir); if (p) return Math.max(p.r, talJ(c, 'Tir')); }
  }
  return talJ(c, w.talent);
}

// ================= Pouvoirs =================
const ppCostOf = (act) => { const m = String(act || '').match(/(\d+)\s*PP/); return m ? +m[1] : null; };
// Résumé d'un pouvoir (1 ou 2 phrases), affiché sans ouvrir la description
const powSum = (d, par) => { const s = d?.s || par?.s; return s ? `<div class="psum">${esc(s)}</div>` : ''; };
function renderPouvoirs(c) {
  const t = R.typeOf(c); const sup = R.supByName(c.superieur);
  const list = c.pouvoirs.map((p, i) => {
    if (couvert(c) && p.n === infiltre(c).pouvoir) return '';
    const d = R.powerDef(p.n) || {}; const par = d.parent ? R.powerDef(d.parent) : null;
    const desc = d.d || par?.d || '';
    const pp = ppCostOf(d.act || par?.act);
    const inv = (d.a && d.a.inv) || !p.r;
    const open = ui.open['p' + i];
    return `<div class="pow">
      <div class="ph"><div class="pn">${esc(p.n)}${actifTag(c, p.n)}${p.tal ? ' <span class="badge">talisman</span>' : p.free ? ' <span class="badge">gratuit</span>' : ''}</div>
        ${ui.mode !== 'normal' && !inv && !p.tal ? pmButtons('pow', i) : ''}
        <div class="pl">${inv ? '—' : L(p.r)}</div></div>
      <div class="meta">${d.nat ? `<span class="badge ${d.nat}">${d.nat}</span>` : ''}${esc(d.act || par?.act || '')}${d.q && d.q !== '—' ? ' · ' + esc(d.q) : ''}</div>
      ${powSum(d, par)}
      <div class="row" style="margin-top:6px">
        ${powBtn(c, p, i, pp)}
        ${!inv ? `<button class="btn sm" data-act="pow-roll" data-i="${i}">Test de pouvoir</button>` : ''}
        ${d.rune ? '' : `<button class="btn sm ghost" data-act="toggle" data-key="p${i}">${open ? 'Masquer' : 'Description'}</button>`}
        <span class="spacer"></span>
        ${ui.mode !== 'normal' ? `<button class="ibtn" style="width:32px;height:32px" data-act="pow-del" data-i="${i}">${icon('trash')}</button>` : ''}
      </div>
      ${open ? `<div class="desc">${esc(desc || 'Pas de description.')}${d.var ? '\n\n' + esc(d.var) : ''}${p.notes ? '\n\nNotes : ' + esc(p.notes) : ''}</div>` : ''}
    </div>`;
  }).join('');
  const doms = sup && sup.dom ? sup.dom.split(',').map((x) => x.trim()) : [];
  return `
  <section class="card">
    <h2>Pouvoirs ${t.nopp ? '' : `<span class="tag">${c.ppCur ?? R.ppMax(c)} / ${R.ppMax(c)} PP</span>`}</h2>
    ${fxBox(c)}${list ? `<div class="lst">${list}</div>` : '<div class="empty">Aucun pouvoir</div>'}
    ${isEdit() || isProg() ? `<div class="row"><button class="btn" data-act="pow-add">${icon('plus')} ${c.type === 'paien' ? 'Ajouter une rune ou un pouvoir' : 'Ajouter un pouvoir'}</button></div>` : ''}
    ${rappel('pow', `Pouvoir activé : une seconde de concentration. Constant : se renouvelle en repayant le coût. Les PP se récupèrent à raison de 1 toutes les 6 heures sans utiliser de pouvoir.${c.type === 'psi' ? ' Psionique : un test du talent associé est nécessaire avant chaque utilisation.' : ''}`)}
  </section>
  ${t.sup && !couvert(c) ? `<section class="card">
    <h2>Pouvoirs de grade <span class="tag">grade ${c.grade || 0}</span></h2>
    ${doms.length ? '<div class="lst">' + doms.map((dm) => { const k = dm.replace('*', ''); const v = +c.gradeDom[k] || 0; return `<div class="trow"><div class="tn">${esc(k)}${dm.includes('*') ? ' <small class="muted">(grade 2+, accord du MJ)</small>' : ''}<br><small class="muted">${esc(R.GRADE_POUVOIRS.slice(1, v + 1).join(' · ') || 'non développé')}</small></div>
      <div class="tl">${v}</div>${ui.mode !== 'normal' ? `<span class="pm"><button data-act="dom" data-key="${esc(k)}" data-v="-1">–</button><button class="plus" data-act="dom" data-key="${esc(k)}" data-v="1">+</button></span>` : ''}</div>`; }).join('') + '</div>' : '<div class="empty">Choisis un supérieur dans le carnet.</div>'}
    ${rappel('grade', `Gratuits, sans PP. À chaque grade : deux niveaux dans un domaine ou un niveau dans deux domaines. 1 détection, 2 création mineure (tentation/sermon), 3 perception, 4 création majeure (ruine/vertu), 5 connaissance, 6 contrôle.`)}
  </section>` : ''}
  ${c.type === 'paien' ? `<section class="card"><h2>Héros païens</h2>${Object.entries(R.PANTHEONS).map(([k, v]) => `<p><b>${k}</b> : <span class="small">${esc(v)}</span></p>`).join('')}
    <h3>Runes vikings</h3><table class="ref">${R.RUNES.map(([n, pa, d]) => `<tr><td><b>${n}</b></td><td>${pa} PA</td><td class="small">${esc(d)}</td></tr>`).join('')}</table></section>` : ''}`;
}

// ================= Portail (onglet « carnet ») =================
// ---- Hiérarchie : invocation, blâmes, avertissements, récompenses (livret de règles, ch. 4) ----
const d66 = () => (1 + Math.floor(Math.random() * 6)) * 10 + 1 + Math.floor(Math.random() * 6);
// Ligne d'une table d66 dont la colonne d vaut « 11-14 » ou « 36 »
const d66Row = (table, d) => table.find((r) => { const [a, b] = String(r.d).split('-').map(Number); return d >= a && d <= (b || a); });
// Faces du d6 qui partagent le même blâme : [[1, 2, texte], [3, 4, texte]…]
const blameGroups = (b) => b.reduce((g, t, i) => { const last = g[g.length - 1]; if (last && last[2] === t) last[1] = i + 1; else g.push([i + 1, i + 1, t]); return g; }, []);
function hierBlock(c, sup) {
  const h = SUP_HIER[sup.n]; const g = +c.grade || 0;
  return `<div class="small" style="margin-top:8px">
      ${h?.grades && g > 0 && h.grades[g - 1] ? `<b>Titre de grade ${g}</b> : ${esc(h.grades[g - 1])}<br>` : ''}
      ${h?.inv ? `<b>Invocation</b> : ${esc(h.inv)}` : ''}${h?.com != null ? `${h?.inv ? ' · ' : ''}<b>Communication</b> : ${esc(String(h.com))}` : ''}${h?.inv || h?.com != null ? '<br>' : ''}
      ${h?.intervention ? `<b>Quand on l'invoque</b> : ${esc(h.intervention)}<br>` : ''}
      ${h?.blames ? `<b>Blâmes (d6)</b> : ${blameGroups(h.blames).map(([a, b, txt]) => `${a === b ? a : a + '-' + b}. ${esc(txt || '—')}`).join(' · ')}` : ''}
    </div>
    <div class="row" style="margin-top:8px">${h?.invKey ? `<button class="btn sm pri" data-act="hier-invoke">Invoquer ${esc(sup.n)}</button>` : ''}<button class="btn sm" data-act="hier-rules">Règles de la hiérarchie</button></div>`;
}
// Invocation du supérieur : test de Foi contre son facteur d'invocation, modifié par la table du livre
function invokeDialog(c) {
  const sup = R.supByName(c.superieur); const h = SUP_HIER[sup?.n]; if (!h?.invKey) return;
  if (R.usesChance(c)) return toast('L\'invocation se fait avec la Foi : impossible avec la Chance');
  const av = R.paAvail(c); const g = +c.grade || 0;
  const secret = admOn(c); // les PA sont tenus par le MJ : leur effet s'applique sans être montré
  if (secret && admSt(c)?.mod?.[c.id] == null) return toast('Table pas encore jointe : le MJ tient tes PA, réessaie dans un instant');
  const paMod = secret ? 0 : R.invocPaMod(av);
  const SIT = [['futile', 'Demande futile', -3], ['vie', 'Situation de vie ou de mort', 1], ['adv', 'Supérieur du camp adverse présent', 1],
    ['ennemi', 'Ennemi personnel du supérieur présent', 2], ['terre', 'Le supérieur est sur terre (et +2 à la MR)', -1], ['retry', 'Deuxième essai dans l\'heure', -4]];
  const LAST = [['', 'Jamais / plus d\'un an', 1], ['1', 'Moins d\'un mois', -4], ['6', 'Entre un et six mois', -2], ['12', 'Entre sept et douze mois', 0]];
  const diff = R.DIFFICULTES.find((d) => d.k === h.invKey);
  dialog(`Invoquer ${sup.n}`, `<p class="small" style="margin-top:0">Test de <b>Foi</b> (${L(carJ(c, 'foi'))}) contre la difficulté <b>${esc(h.inv)}</b> (${diff.n}).</p>
    ${SIT.map(([k, n, m]) => `<label class="small" style="display:block"><input type="checkbox" data-inv="${k}" data-m="${m}"> ${esc(n)} (${sgn(m)})</label>`).join('')}
    <div class="field" style="margin-top:8px"><label>Dernière invocation réussie</label><select id="inv-last">${LAST.map(([k, n, m]) => `<option value="${m}">${esc(n)} (${sgn(m)})</option>`).join('')}</select></div>
    <p class="small muted">Automatique : grade ${g} (${sgn(g)}), ${secret ? 'avis de l’administration (secret)' : `PA disponibles ${av} (${sgn(paMod)})`}.</p>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="inv-go">Lancer le test</button>`);
  dlg.querySelector('#inv-go').onclick = () => {
    const boxes = [...dlg.querySelectorAll('[data-inv]:checked')];
    const shift = boxes.reduce((a, b) => a + +b.dataset.m, 0) + +dlg.querySelector('#inv-last').value + g + paMod;
    const terre = boxes.some((b) => b.dataset.inv === 'terre');
    closeDlg();
    openRoll({ label: `Invocation de ${sup.n}`, r: carJ(c, 'foi'), char: c, after: (res) => {
      const mr = res.mr + (terre ? 2 : 0);
      const row = HIERARCHIE.invocation.resultats.find((x) => { const m = String(x.mr).match(/^(\d+)(?:-(\d+)|\+)?/); return m && mr >= +m[1] && (x.mr.endsWith('+') || mr <= +(m[2] || m[1])); });
      return `${terre ? `MR ${mr} avec le bonus du supérieur sur terre. ` : ''}${esc(row?.effet || '')}${h.intervention ? `<br><i>${esc(h.intervention)}</i>` : ''}`;
    } });
    rollState.diff = h.invKey; rollState.shift = shift; if (secret) rollState.secret = admSt(c)?.mod?.[c.id] ?? 0; showRoll();
  };
}
function hierRulesDialog(c) {
  const H = HIERARCHIE; const li = (rows, a, b) => `<ul class="small">${rows.map((r) => `<li><b>${esc(String(r[a]))}</b> : ${esc(String(r[b] ?? ''))}</li>`).join('')}</ul>`;
  const com = H.communication;
  dialog('Règles de la hiérarchie', `<div class="small">
    <h3>Invocation</h3><p>${esc(H.invocation.principe)}</p><p>${esc(H.invocation.test)}</p>${li(H.invocation.modificateurs, 'cond', 'mod')}${li(H.invocation.resultats, 'mr', 'effet')}<p class="muted">${esc(H.invocation.notes || '')}</p>
    <h3>Communication</h3><p>${esc(com.principe)}</p>${(com.methodes || []).map((m) => `<p><b>${esc(m.n)}</b> — ${esc(m.difficulte || '')}${m.risque ? ` · ${esc(m.risque)}` : ''}</p>`).join('')}
    ${com.modificateurs ? li(com.modificateurs, 'cond', 'mod') : ''}${com.arrivee ? `<p><b>Délai d'arrivée</b> : ${esc(typeof com.arrivee === 'string' ? com.arrivee : (Array.isArray(com.arrivee) ? com.arrivee.map((a) => Object.values(a).join(' : ')).join(' ; ') : JSON.stringify(com.arrivee)))}</p>` : ''}
    <h3>Récompenses</h3><p>${esc(H.recompenses.principe || '')}</p>${H.recompenses.bareme ? li(H.recompenses.bareme, 'cond', 'pa') : ''}<p><b>Demander</b> : ${esc(H.recompenses.demander || '')}</p><p><b>Exiger</b> : ${esc(H.recompenses.exiger || '')}</p>${li(H.recompenses.table, 'd', 'effet')}
    <h3>Avertissements</h3><p>${esc(H.avertissements.principe)}</p>${li(H.avertissements.table, 'd', 'effet')}
    <h3>Blâmes</h3><p>${esc(H.blames.principe)}</p>
    <p class="muted">${esc(H.pages || '')}</p></div>`);
}
// ---- Portrait du personnage (comme la fiche Dragonbane) ----
// Image réduite en JPEG et gardée dans la fiche : elle suit la sauvegarde en ligne et l'export.
// portrait : 600 × 800 au plus (~200 Ko) ; portraitMini : vignette (~15 Ko) pour la bannière, le sélecteur et la table du MJ
function readPortrait(file, maxW = 600, maxH = 800, maxLen = 270000) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, maxW / img.width, maxH / img.height);
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      const g = cv.getContext('2d');
      g.fillStyle = '#1d1d23'; g.fillRect(0, 0, cv.width, cv.height); // fond des images transparentes
      g.drawImage(img, 0, 0, cv.width, cv.height);
      let q = 0.85; let data = cv.toDataURL('image/jpeg', q);
      while (data.length > maxLen && q > 0.45) { q -= 0.1; data = cv.toDataURL('image/jpeg', q); }
      resolve(data);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
    img.src = url;
  });
}
// Téléphone ou tablette : on propose aussi l'appareil photo
const canCamera = () => matchMedia('(pointer: coarse)').matches;
function chooseImage(camera, onFile) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  if (camera) inp.setAttribute('capture', 'user');
  inp.onchange = () => { const f = inp.files[0]; if (f) onFile(f); };
  inp.click();
}
function pickPortrait(camera = false) {
  const c = C(); if (!c) return;
  chooseImage(camera, async (f) => {
    try {
      c.portrait = await readPortrait(f);
      c.portraitMini = await readPortrait(f, 160, 200, 20000);
      commit(); toast('Portrait ajouté');
    } catch (e) { toast(e.message || 'Image illisible'); }
  });
}
const miniOf = (c) => c?.portraitMini || c?.portrait || '';
// Pastille ronde : portrait, sinon l'initiale
const crest = (c, cls = '') => (miniOf(c) ? `<span class="crest photo ${cls}" style="background-image:url('${miniOf(c)}')"></span>`
  : `<span class="crest ${cls}">${esc((c?.nom || '?').trim().charAt(0).toUpperCase())}</span>`);
// Colonne portrait de la carte Identité : l'image, ou un cadre vide avec les boutons d'ajout
function portraitBox(c) {
  if (!c.portrait) {
    return `<div class="id-photo empty">
      <div class="ph-frame">${icon('image')}<small>Portrait</small></div>
      ${canCamera() ? '<button class="btn sm" data-act="portrait-pick" data-cam="1">Photo</button>' : ''}
      <button class="btn sm" data-act="portrait-pick">${canCamera() ? 'Image' : 'Ajouter'}</button>
    </div>`;
  }
  return `<div class="id-photo"><button class="portrait" data-act="portrait-view" aria-label="Voir le portrait"><img src="${c.portrait}" alt="Portrait de ${esc(c.nom || 'ton personnage')}"></button></div>`;
}
function portraitDialog() {
  const c = C(); if (!c?.portrait) return;
  dialog(esc(c.nom || 'Portrait'), `<img class="portrait-full" src="${c.portrait}" alt="Portrait de ${esc(c.nom || 'ton personnage')}">`,
    `<button class="btn ghost" data-dact="portrait-del">Retirer</button><span class="spacer"></span>${canCamera() ? '<button class="btn" data-dact="portrait-cam">Photo</button>' : ''}<button class="btn pri" data-dact="portrait-change">Changer</button>`);
}
// ================= Vie privée =================
// c.vie = { q: { 'ange-0': 'b', … }, bg: 'background' }
const vieCamp = (c) => { const t = R.TYPES[faux(c).type]; return t?.sup ? t.camp : ''; }; // un infiltré répond au questionnaire de sa couverture
function vieAnswers(c) { // [question, réponse choisie] des questions qui s'appliquent
  const camp = vieCamp(c); const Q = VIE_Q[camp]; const a = c.vie?.q || {};
  if (!Q) return [];
  return Q.qs.map((x, i) => [x, a[`${camp}-${i}`], i]).filter(([x]) => !x.dep || a[`${camp}-${x.dep.q}`] === x.dep.v);
}
// ---- Portail de l'administration : un seul onglet, un faux site officiel au nom du camp affiché ----
const SITE = {
  ange: { admin: 'Administration céleste', mot: 'Foi, ordre, formulaires', nom: 'MyHeaven', marque: 'My<wbr>Heaven', url: 'www.myheaven.paradis', carte: 'Carte d’agent céleste', fin: 'Valable jusqu’au Jugement dernier',
    pied: ['Guichets ouverts tous les jours, sauf le septième.', 'Vos données sont conservées pour l’éternité. Vos péchés aussi.'] },
  demon: { admin: 'Administration infernale', mot: 'Rendement, souffrance, paperasse', nom: 'MyFuckingHell', marque: 'MyFucking<wbr>Hell', url: 'www.myfuckinghell.enfer', carte: 'Carte d’agent infernal', fin: 'Valable jusqu’à l’Apocalypse',
    pied: ['Guichets ouverts le 6 de chaque mois, de 6 h 00 à 6 h 06.', 'Vos données sont revendues. Votre âme l’est déjà.'] },
  neutre: { admin: 'Bureau des non-alignés', mot: 'Ni en haut, ni en bas', nom: 'MyAdmin', marque: 'My<wbr>Admin', url: 'www.myadmin.terre', carte: 'Titre de séjour terrestre', fin: 'Valable jusqu’à preuve du contraire',
    pied: ['Guichets ouverts selon l’humeur de l’agent.', 'Aucune des deux autres administrations ne reconnaît ce service.'] },
};
const siteOf = (c) => SITE[R.typeOf(vue(c)).camp] || SITE.neutre;
const dossierNo = (c) => { let h = 7; for (const x of String(c.id)) h = (h * 31 + x.charCodeAt(0)) % 100000000; const n = String(h).padStart(8, '0'); return `${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`; };
const ID_CHAMPS = [['corps', 'corps d’accueil'], ['age', 'âge apparent'], ['metier', 'métier'], ['contact', 'contact'], ['apparence', 'apparence']];
const idManque = (c) => ID_CHAMPS.filter(([k]) => !String(c.identite?.[k] || '').trim()).map((x) => x[1]);
// Pages du portail : [clé, titre, état affiché à l'accueil]
function sitePages(c) {
  const t = R.typeOf(vue(c)); const v = vue(c); const m = idManque(c).length; const r = admOn(c) && admSt(c) ? ADM.openReq(jw.state, c.id) : null;
  const qs = vieAnswers(c); const nr = qs.filter(([, x]) => x).length;
  return [
    ['identite', 'Mon identité', m ? `${m} champ${m > 1 ? 's' : ''} à remplir` : 'Dossier complet'],
    ['hierarchie', t.sup ? 'Ma hiérarchie' : 'Ma nature', supLine(v)],
    admOn(c) ? ['adm', 'Mes demandes', r ? 'Une demande en cours' : c.adm.choix ? 'Récompense à choisir' : 'Aucune demande en cours'] : ['adm', 'Mes points d’administration', `${R.paAvail(c)} PA disponibles`],
    ADM.admType(c) && ['messages', 'Ma messagerie', !admOn(c) ? 'Service fermé' : chatNew(c) ? `${chatNew(c)} nouveau${chatNew(c) > 1 ? 'x' : ''} message${chatNew(c) > 1 ? 's' : ''}` : 'Aucun nouveau message'],
    ['vie', 'Ma vie privée', qs.length ? `${nr} réponse${nr > 1 ? 's' : ''} sur ${qs.length}` : c.vie?.bg ? 'Récit enregistré' : 'Récit à rédiger'],
    store.configured && ['table', 'Ma table de jeu', c.table ? `Partagé avec ${c.tableName || c.table}` : 'Dossier non partagé'],
    ['notes', 'Mes notes', String(c.notes || '').trim() ? 'Notes enregistrées' : 'Aucune note'],
  ].filter(Boolean);
}
// Cadre du site : adresse, bandeau, fil d'Ariane, menu, pied de page
function siteShell(c, page, body) {
  const S = siteOf(c); const camp = R.typeOf(vue(c)).camp; const pages = sitePages(c); const cur = pages.find((p) => p[0] === page);
  return `<div class="site site-${camp}">
    <div class="site-url" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><span>https://<b>${S.url}</b>/${cur ? page : 'accueil'}</span></div>
    <header class="site-h"><div class="site-logo">${CAMP_ICO[camp === 'neutre' ? 'tiers' : camp]}<div><b>${S.nom}</b><small>${S.mot}</small></div></div>
      <div class="site-srv"><b>${S.admin}</b><small>Dossier n° ${dossierNo(c)}</small></div></header>
    <div class="site-b ${cur ? 'sub' : ''}">
      ${cur ? `<nav class="site-m" aria-label="Pages du portail"><button data-act="site">Accueil</button>${pages.map(([k, l]) => `<button class="${k === page ? 'on' : ''}" ${k === page ? 'aria-current="page"' : ''} data-act="site" data-v="${k}">${l}</button>`).join('')}</nav>` : ''}
      <div class="site-p">${cur ? `<div class="site-ariane"><button data-act="site">Accueil</button><span aria-hidden="true">›</span><span>${cur[1]}</span></div>` : ''}${body}</div>
    </div>
    <footer class="site-f"><b>${S.admin}</b>${S.pied.map((x) => `<span>${x}</span>`).join('')}</footer>
  </div>`;
}
// Accueil du dossier : carte d'agent, ce qui attend une réponse, puis les pages
function siteAccueil(c) {
  const S = siteOf(c); const v = vue(c); const sup = R.supByName(v.superieur); const t = R.typeOf(v);
  const m = idManque(c); const r = admOn(c) && admSt(c) ? ADM.openReq(jw.state, c.id) : null; const qs = vieAnswers(c); const nq = qs.filter(([, x]) => !x).length;
  const last = admOn(c) ? c.adm.log?.at(-1) : null;
  const avis = [
    chatNew(c) && ['messages', 'Vous avez un message !', 'Lire'],
    c.adm?.nv?.length && ['adm', 'L’administration vous a répondu.', 'Lire'],
    c.adm?.choix && admOn(c) && ['adm', 'Vous pouvez choisir votre récompense.', 'Choisir'],
    r && ['adm', `${ADM.REQ[r.type]} déposée le ${jj(r.day)} : en cours de traitement.`, 'Suivre'],
    c.secCredit && admOn(c) && ['adm', `${c.secCredit} rang${c.secCredit > 1 ? 's' : ''} de talent secondaire à placer.`, 'Placer'],
    last && ['adm', `Dernier courrier : ${last.titre}${last.verdict ? ', ' + last.verdict.toLowerCase() : last.kind === 'reponse' ? (last.ok ? ', acceptée' : ', refusée') : ''} (${jj(last.day)}).`, 'Lire'],
    c.limitations.length && !couvert(c) && ['hierarchie', `${c.limitations.length} mention${c.limitations.length > 1 ? 's' : ''} disciplinaire${c.limitations.length > 1 ? 's' : ''} à votre dossier.`, 'Consulter'],
    m.length && ['identite', `Pièces manquantes : ${m.join(', ')}.`, 'Compléter'],
    nq && ['vie', `Déclaration de vie privée : ${nq} question${nq > 1 ? 's' : ''} sans réponse.`, 'Répondre'],
  ].filter(Boolean);
  return `<div class="site-top"><div class="agent">
      <div class="agent-t"><b>${S.carte}</b><span>n° ${dossierNo(c)}</span></div>
      <button class="agent-ph" data-act="${c.portrait ? 'portrait-view' : 'site'}" data-v="identite" aria-label="${c.portrait ? 'Voir le portrait' : 'Ajouter un portrait'}">${c.portrait ? `<img src="${c.portrait}" alt="">` : `${icon('user')}<small>Photo manquante</small>`}</button>
      <dl><div class="nom"><dt>Nom</dt><dd>${esc(c.nom || 'Sans nom')}</dd></div><div><dt>Statut</dt><dd>${esc(t.n)}</dd></div>
        ${sup ? `<div><dt>Service</dt><dd>${esc(sup.n)}</dd></div>` : ''}${t.sup ? `<div><dt>Grade</dt><dd>${c.grade || 0}</dd></div>` : ''}</dl>
      <div class="agent-b">${S.fin}</div></div>
    <section class="site-avis"><h2>Bonjour ${esc(c.nom || 'à vous')}</h2>
      ${avis.length ? `<ul>${avis.map(([k, x, l]) => `<li><span>${esc(x)}</span><button data-act="site" data-v="${k}">${l}</button></li>`).join('')}</ul>` : '<p>Votre dossier est à jour. Aucune démarche ne vous attend.</p>'}</section></div>
    <h2 class="site-t">Mes démarches</h2>
    <div class="site-tiles">${sitePages(c).map(([k, l, e]) => `<button data-act="site" data-v="${k}"><b>${l}</b><small>${esc(e)}</small></button>`).join('')}</div>`;
}
function renderVie(c) {
  const camp = vieCamp(c); const Q = VIE_Q[camp]; const qs = vieAnswers(c);
  const done = qs.filter(([, v]) => v).length;
  let num = 0;
  return `<div class="site-vie">
  ${Q ? `<section class="card"><h2>Déclaration de vie privée</h2>
    <p class="site-form">Formulaire ${camp === 'ange' ? '7-77 B' : '66-6 B'}, à remplir par l’agent incarné</p>
    <div class="site-prog"><div role="progressbar" aria-valuemin="0" aria-valuemax="${qs.length}" aria-valuenow="${done}" aria-label="Questions remplies"><i style="width:${qs.length ? (done / qs.length) * 100 : 0}%"></i></div><span>${done === qs.length ? 'Déclaration complète' : `${done} sur ${qs.length} remplies`}</span></div>
    ${qs.map(([x, v, i]) => `<fieldset class="site-q${x.dep ? ' sub' : ''}"><legend>${x.dep ? '' : `${++num}. `}${esc(x.q)}</legend>
      ${x.opts.map((o) => `<button class="site-o${v === o.k ? ' on' : ''}" role="radio" aria-checked="${v === o.k}" data-act="vie-pick" data-key="${camp}-${i}" data-v="${o.k}"><i></i><span>${esc(o.t)}</span></button>`).join('')}</fieldset>`).join('')}
    ${rappel('vie', `Ce que fait ton ${camp === 'ange' ? 'ange' : 'démon'} quand il n’est pas en mission. Choisis une réponse par question (touche-la de nouveau pour l’enlever). <i>${esc(Q.ref)}</i>`, 'Aide')}
  </section>` : ''}
  <section class="card"><h2>Récit de vie</h2>
    <p class="site-form">${Q ? 'Annexe à la déclaration' : 'Le questionnaire du livre ne concerne que les anges et les démons : raconte ici la vie privée du personnage'}</p>
    <div class="grid" data-form="vie"><div class="field full"><label for="vie-bg">Histoire du personnage, avant et depuis son incarnation</label>
      <textarea id="vie-bg" name="vie.bg" rows="14" placeholder="D’où il vient, ce qu’il a vécu, ses proches, ses secrets, ce qui le fait avancer…">${esc(c.vie?.bg || '')}</textarea></div></div>
    ${rappel('bg', `Enregistré tout seul. Visible du MJ quand ta fiche est partagée avec une table.`, 'Aide')}
  </section></div>`;
}
// Portail d'un infiltré sous couverture : la hiérarchie du faux camp, et un œil discret pour voir la vraie
function couvCard(c) {
  const f = faux(c); const sup = R.supByName(f.superieur); const demon = f.type === 'demon';
  return `<section class="card">
    <h2>${demon ? 'Hiérarchie infernale' : 'Hiérarchie céleste'} <span class="spacer"></span><button class="ibtn couv-eye" data-act="couv-off" title="Plus de détails" aria-label="Plus de détails">${icon('eye')}</button></h2>
    <p style="margin-top:0">${esc(R.TYPES[f.type].n)} de <b>${esc(sup.n)}</b>, ${esc(sup.titre)} · grade ${c.grade || 0}</p>
    ${sup.desc ? `<p class="supdesc">${esc(sup.desc)}</p>` : ''}${supMaj(sup)}
    <div class="small">${sup.rec ? `<b>Récupération des PP</b> : ${esc(sup.rec)}<br>` : ''}${sup.promo ? `<b>Gagner des PA</b> : ${esc(sup.promo)}<br>` : ''}${sup.dom ? `<b>Domaines</b> : ${esc(sup.dom.replace(/\*/g, ' (grade 2+)'))}` : ''}</div>
  </section>`;
}
const supsCamp = (camp, crea = null) => R.SUPERIEURS.filter((s) => s.camp === camp && supOk(crea, s.n)).sort((a, b) => a.n.localeCompare(b.n, 'fr', { sensitivity: 'base' }));
function couvForm(c) {
  const i = INFILTRES[c.superieur]; if (!i || c.type !== i.vrai) return '';
  return `<div class="couv-form"><h3>Couverture</h3>
    <div class="field"><label for="couv-sup">Je me fais passer pour ${i.faux === 'demon' ? 'un démon' : 'un ange'} de</label><select id="couv-sup"><option value="">— pas de couverture —</option>${supsCamp(i.faux).map((s) => `<option ${c.couverture?.superieur === s.n ? 'selected' : ''} value="${esc(s.n)}">${esc(s.n)} — ${esc(s.titre)}</option>`).join('')}</select></div>
    ${infiltre(c) && c.creation !== 'crea' ? '<button class="btn pri" data-act="couv-on">Reprendre ma couverture</button>' : ''}
    ${rappel('couv', `Sous couverture, ta fiche affiche ce faux camp et ce faux supérieur : couleurs, en-tête, portail, liste des personnages, impression. Pour revoir ta vraie identité, touche l'œil de la page Ma hiérarchie. Seul ton MJ est prévenu. Dans la messagerie, les dossiers de ton vrai supérieur et de ton vrai camp sont cachés jusque-là.`, 'Aide')}</div>`;
}
// Sanctions en cours, décidées par le MJ : lecture seule quand il tient l'administration, sinon retirées à la main
function sanctCard(c) {
  const l = c.limitations; if (!l.length) return '';
  const on = admOn(c); const st = on && admSt(c); const busy = st && ADM.openReq(jw.state, c.id);
  const fin = (x) => (ADM.creation(x) ? 'Choisi à la création du personnage.' : x.k === 'Blâme' ? 'Levé quand vous aurez fait amende honorable.' : x.k === 'Avertissement' ? 'Infligé par l’administration, levé quand elle sera de nouveau satisfaite de vous.' : 'Levée sur décision de votre hiérarchie.');
  return `<section class="card">
    <h2>Sanctions en cours <span class="tag">${l.length}</span></h2>
    ${l.map((x, i) => `<div class="adm-msg no"><div class="row"><b style="flex:1">${esc(x.k)}</b>${on ? '' : `<button class="btn sm" data-act="lim-del" data-i="${i}">Lever</button>`}</div>
      <div class="adm-txt">${esc(x.txt)}</div><div class="small muted">${fin(x)}</div>
      ${st && x.k === 'Blâme' ? `<div class="row" style="margin-top:6px"><button class="btn sm" data-act="adm-amende" data-i="${i}" ${busy ? 'disabled' : ''}>Faire amende honorable</button>${busy ? '<small>Une demande est déjà en cours.</small>' : ''}</div>` : ''}</div>`).join('')}
    ${rappel('lim', `C'est le MJ qui décide des sanctions. Un avertissement tombe quand le total de PA descend à –5 ou moins, et il est retiré quand le total remonte à 0. Un blâme est infligé par le supérieur pour une grosse faute, jusqu'à ce que le personnage fasse amende honorable.`)}
  </section>`;
}
function renderCarnet(c) {
  const cv = couvert(c);
  const t = R.typeOf(c); const sup = cv ? null : R.supByName(c.superieur);
  const id = c.identite;
  const crea = c.creation === 'crea'; // ensuite, type, supérieur et grade ne se changent plus ici
  const ame = R.usesChance(c) ? 'Chance' : 'Foi';
  const lu = [['Type', t.n], t.tiers && ['Puissance', t.tierName || t.tiers[c.tier || 0]?.[0]], (t.sup || t.camp !== 'neutre') && [t.camp === 'ange' ? 'Archange' : 'Prince-démon', sup ? `${sup.n}, ${sup.titre}` : 'Aucun'],
    t.sup && ['Grade', `Grade ${c.grade || 0}`], ['Caractéristique d’âme', ame], t.renegat && ['Apostat', c.apostat ? 'Oui (Chance, aura grise)' : 'Non']].filter(Boolean);
  const supOpts = [['', '— aucun —'], ...R.SUPERIEURS.filter((s) => s.camp === t.camp || t.camp === 'neutre').map((s) => [s.n, s.n + ' — ' + s.titre + (s.src === 'dudule' ? ' (Dudule)' : s.src === 'maison' ? ' (maison)' : '')])];
  const av = R.paAvail(c);
  const page = sitePages(c).some((p) => p[0] === ui.site) ? ui.site : '';
  if (!page) return siteShell(c, '', siteAccueil(c));
  return siteShell(c, page, { vie: () => renderVie(c), identite: () => `
  <section class="card">
    <h2>Mon identité</h2>
    <div class="id-wrap">
      <div class="grid g2" data-form="id">
        ${F.text('nom', 'Nom', c.nom, 'full')}
        ${F.text('identite.corps', 'Corps d\'accueil / identité humaine', id.corps)}
        ${F.text('identite.age', 'Âge apparent', id.age)}
        ${F.text('identite.metier', 'Métier / couverture', id.metier)}
        ${F.text('identite.contact', 'Contact', id.contact)}
        ${F.area('identite.apparence', 'Apparence, personnalité', id.apparence)}
      </div>
      ${portraitBox(c)}
    </div>
  </section>`, hierarchie: () => `
  ${cv ? '' : sanctCard(c)}${cv ? couvCard(c) : `<section class="card">
    <h2>${t.camp === 'ange' ? 'Hiérarchie céleste' : t.camp === 'demon' ? 'Hiérarchie infernale' : 'Nature'}</h2>
    ${!crea ? `<dl class="site-lu">${lu.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : `<div class="grid g2" data-form="id">
      ${F.select('type', 'Type', c.type, Object.entries(R.TYPES).map(([k, v]) => [k, v.n]))}
      ${t.tiers ? F.select('tier', 'Puissance', c.tier || 0, t.tiers.map((x, i) => [i, x[0] + ' (' + x[1] + ' PA)'])) : '<div></div>'}
      ${t.sup || t.camp !== 'neutre' ? F.select('superieur', t.camp === 'ange' ? 'Archange' : 'Prince-démon', c.superieur, supOpts) : ''}
      ${t.sup ? F.select('grade', 'Grade', c.grade || 0, [0, 1, 2, 3].map((g) => [g, 'Grade ' + g])) : ''}
      ${t.ameLibre ? F.select('chance', 'Caractéristique d\'âme', c.chance ? '1' : '0', [['1', 'Chance'], ['0', 'Foi païenne']]) : `<div class="field"><label>Caractéristique d'âme</label><div>${ame}</div></div>`}
      ${t.renegat ? F.select('apostat', 'Apostat', c.apostat ? '1' : '0', [['0', 'Non'], ['1', 'Oui (Chance, aura grise)']]) : ''}
    </div>`}
    ${sup ? `<div style="margin-top:10px" class="small">
      <b>${esc(sup.n)}</b>, ${esc(sup.titre)}${sup.prof ? ` · profil courant : ${esc(sup.prof)}` : ''}<br>
      ${sup.desc ? `<p class="supdesc">${esc(sup.desc)}</p>` : ''}${supMaj(sup)}
      ${sup.rec ? `<b>Récupération des PP</b> : ${esc(sup.rec)}<br>` : ''}
      ${sup.promo ? `<b>Gagner des PA</b> : ${esc(sup.promo)}<br>` : ''}
      ${sup.dom ? `<b>Domaines</b> : ${esc(sup.dom.replace(/\*/g, ' (grade 2+)'))}<br>` : ''}
      ${sup.pw ? `<b>Pouvoirs de base</b> : ${esc(sup.pw)}` : ''}
      ${sup.avantage ? `<br><b>Avantage</b> : ${esc(sup.avantage)}` : ''}
    </div>${t.sup ? hierBlock(c, sup) : ''}` : ''}
    ${couvForm(c)}
    ${t.sup || t.note ? rappel('nature', [t.sup && R.GRADES[c.grade || 0].txt, t.note].filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join('')) : ''}
    ${t.sup && !admOn(c) ? rappel('sanct', `<div class="row"><select class="inp" id="lim-k" style="max-width:190px" aria-label="Sanction">${ADM.SANCTIONS.map((k) => `<option>${k}</option>`).join('')}</select><input class="inp" id="lim-txt" style="flex:1;min-width:140px" aria-label="Effet de la sanction" placeholder="Effet, tel que le MJ l’a dit"><button class="btn" data-act="lim-add">Noter</button></div>`, 'Noter une sanction décidée par le MJ') : ''}
  </section>`}`, adm: () => `
  ${admOn(c) ? renderAdmCard(c) : `<section class="card">
    <h2>Points d'administration <span class="tag">${av} disponibles</span></h2>
    <div class="annexes"><span class="pill">Gagnés <b>${c.pa.total || 0}</b></span><span class="pill light">Dépensés <b>${c.pa.spent || 0}</b></span></div>
    <div class="row" style="margin-top:8px"><input class="inp" style="max-width:90px" type="number" id="pa-gain" placeholder="PA"><input class="inp" style="flex:1;min-width:140px" id="pa-why" placeholder="Mission, raison…"><button class="btn pri" data-act="pa-gain">Ajouter</button></div>
    ${c.pa.log.length ? `<h3>Historique</h3>${c.pa.log.slice().reverse().slice(0, 30).map((e, j) => {
      const i = c.pa.log.length - 1 - j;
      return `<div class="trow small"><div class="tn">${esc(e.label)} <span class="muted">${new Date(e.t).toLocaleDateString('fr-FR')}</span></div><b>${e.gain ? '+' + e.gain : '–' + e.cost}</b>${i === c.pa.log.length - 1 ? `<button class="ibtn" style="width:30px;height:30px" data-act="pa-undo" title="Annuler">${icon('undo')}</button>` : ''}</div>`;
    }).join('')}` : ''}
    ${t.sup ? `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="hier-reward">Récompense de l'administration (d66)</button></div>` : ''}
    ${rappel('pa', `L'administration ne communique jamais le total de PA : c'est le MJ qui les distribue. Passer en mode « PA » (bouton en haut) pour les dépenser.`)}
  </section>`}`, table: () => renderTableCard(c), messages: () => renderChat(c), notes: () => `
  <section class="card">
    <h2>Mes notes</h2>
    <div class="grid" data-form="id">${F.area('notes', 'Notes', c.notes)}</div>
    ${rappel('notes', `Possessions, armes, armures et équipement : onglet <b data-act="go-sac" style="cursor:pointer;text-decoration:underline">Sac</b>.`, 'Aide')}
  </section>` }[page]());
}

// Fiche d'une caractéristique (livre de base p. 31-35) : bouton « i » de la fiche (r = rang du personnage) et Biblio
function caracFiche(k, r = null) {
  const I = CARAC_INFO[k]; const n = r == null ? null : R.lvlInt(r);
  const cur = n == null ? null : Math.min(n, I.niv.at(-1)[0]);
  const chiffres = n == null ? [] : caracChiffres(k, n);
  const tbl = (t) => `<h3>${esc(t.t)}</h3><div class="md-tw"><table class="ref"><tr>${t.h.map((x) => `<th>${esc(x)}</th>`).join('')}</tr>${t.l.map((l) => `<tr>${l.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div>${t.note ? `<p class="small muted">${esc(t.note)}</p>` : ''}`;
  return `<div class="carac-f"><p>${esc(I.d)}</p>
    ${chiffres.length ? `<h3>Au niveau ${L(r)}</h3><table class="ref">${chiffres.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td></tr>`).join('')}</table>` : ''}
    <h3>Les niveaux</h3><table class="ref">${I.niv.map(([v, t]) => `<tr class="${v === cur ? 'cur' : ''}"><td><b>${v}</b></td><td>${esc(t)}</td></tr>`).join('')}</table>
    ${I.apps ? `<h3>Applications</h3>${I.apps.map(([a, b]) => `<p class="small"><b>${esc(a)}.</b> ${esc(b)}</p>`).join('')}` : ''}
    ${(I.tables || []).map(tbl).join('')}
    <p class="small muted">Livre de base, p. ${I.page} (résumé).</p></div>`;
}

// Fiche d'un talent (livre de base p. 36-39) : bouton « i » de la fiche et Biblio
// levels : [[libellé, rang]] du personnage, avec les seuils de réussite par difficulté
const TAL_KIND = { g: 'générique', s: 'spécifique', m: 'multiple', lang: 'multiple' };
const TAL_CAT = { p: 'principal', s: 'secondaire', e: 'exotique', psi: 'psionique' };
function talentFiche(c, name, levels = null) {
  const t = R.talentDef(name); const I = TALENT_FICHE[name];
  const psi = t.cat === 'psi';
  const difs = R.DIFFICULTES.filter((x) => x.s != null);
  const carac = t.car ? (t.car === 'foi' ? 'Foi / Chance' : R.CARACS.find((k) => k.k === t.car).n) : 'aucune caractéristique';
  const p = (a, b) => `<p class="small"><b>${esc(a)}.</b> ${esc(b)}</p>`;
  return `<div class="carac-f"><p class="small muted">${carac} · ${t.inne ? 'inné' : 'acquis'} · ${TAL_CAT[t.cat]} · ${TAL_KIND[t.kind]}</p>
    <p>${esc(psi ? 'Talent des psioniques : il sert à utiliser les pouvoirs de sa famille.' : I.d)}</p>
    ${levels?.length ? `<h3>Tes chances</h3><div class="md-tw"><table class="ref"><tr><th>Difficulté</th>${levels.map(([l, r]) => `<th>${esc(l)} ${L(r)}</th>`).join('')}</tr>${difs.map((x) => `<tr><td>${x.n}</td>${levels.map(([, r]) => `<td>${R.seuilStandard(r, x.s).seuil ?? '—'}</td>`).join('')}</tr>`).join('')}</table></div><p class="small muted">Seuil à ne pas dépasser avec les deux premiers dés, hors blessures et modificateurs.</p>` : ''}
    ${psi ? p('Pouvoirs', R.PSI_POUVOIRS[name].join(', ')) + p('Utiliser un pouvoir', 'Test de ce talent : Difficile, Facile au calme, Très difficile en combat. En cas d\'échec : –1 PF.') + p('Limite', 'Le niveau d\'un pouvoir ne peut pas dépasser celui de son talent.') : ''}
    ${(I?.u || []).map(([a, b]) => p(a, b)).join('')}
    ${I?.spe ? p('Exemples de spécialités', I.spe.join(', ')) : ''}
    ${I?.sup ? p('Secondaire pour', I.sup.join(', ')) : ''}
    ${t.kind === 'lang' ? '' : p(t.inne ? 'Inné' : 'Acquis', t.inne ? 'Utilisable normalement même sans l\'avoir développé, au niveau de base.' : 'Sans l\'avoir développé, on ne réussit que des tâches simples (« novice »).')}
    <p class="small muted">${psi ? 'Les Petites Apocalypses' : `Livre de base, p. ${I.p}`} (résumé).</p></div>`;
}

// ================= Bibliothèque =================
// Fiche de règles d'un supérieur : Biblio et tiroirs du générateur
// Note « Mise à jour 2026 » (création de la table, en plus du texte des livres)
const supMaj = (s) => (s.maj ? `<div class="maj2026"><b>Mise à jour 2026</b>${s.maj.terrains ? ` <span class="muted">· ${esc(s.maj.terrains)}</span>` : ''}<p>${esc(s.maj.txt)}</p></div>` : '');
const supFiche = (s) => `${s.prof ? `<b>Profil</b> : ${esc(s.prof)}\n` : ''}${s.c ? `<b>Caractéristiques</b> : ${R.CARACS.map((k, i) => k.ab + ' ' + (s.c[i] ? sgn(s.c[i]) : '—')).join(', ')}\n` : ''}${s.tp ? `<b>Talents principaux</b> : ${esc(s.tp)}\n<b>Talents secondaires</b> : ${esc(s.ts)}\n` : ''}${s.pw ? `<b>Pouvoirs</b> : ${esc(s.pw)}${s.pp ? ', +' + s.pp + ' PP' : ''}\n` : ''}${s.rec ? `<b>Récupération</b> : ${esc(s.rec)}\n` : ''}${s.promo ? `<b>Promotion</b> : ${esc(s.promo)}\n` : ''}${s.dom ? `<b>Domaines</b> : ${esc(s.dom)}` : ''}`;
function renderBiblio(c) {
  const tabs = [['pouvoirs', 'Pouvoirs'], ['sup', 'Supérieurs'], ['caracs', 'Caracs'], ['talents', 'Talents'], ['armes', 'Armes'], ['regles', 'Règles']];
  let body = '';
  const q = norm(ui.q);
  if (ui.biblio === 'pouvoirs') {
    const list = R.POUVOIRS.filter((p) => !q || norm(p.n + ' ' + p.d).includes(q)).filter((p) => !ui.onlyAccess || R.powerAccessible(c, p));
    body = `<div class="row" style="margin-bottom:8px"><label class="small"><input type="checkbox" data-act="only-access" ${ui.onlyAccess ? 'checked' : ''}> Seulement ceux accessibles à ${esc(c.nom || 'ce personnage')}</label><span class="spacer"></span><span class="small muted">${list.length} pouvoirs</span></div><div class="lst">` +
      list.slice(0, 150).map((p) => {
        const par = p.parent ? R.powerDef(p.parent) : null;
        const open = ui.open['b' + p.n];
        return `<div class="pow"><div class="ph"><div class="pn">${esc(p.n)}</div><span class="small muted">${hasPA(p) ? `${R.powerUnitCost(c, p)} PA${p.a?.inv ? '' : '/rang'}` : ''}</span>
          <button class="btn sm ghost" data-act="toggle" data-key="b${esc(p.n)}">${open ? '–' : '+'}</button></div>
          <div class="meta"><span class="badge ${p.nat}">${p.nat}</span>${esc(p.act)} · <i>${esc(accessTxt(p))}</i>${p.q && p.q !== '—' ? ' · ' + esc(p.q) : ''}</div>
          ${powSum(p, par)}
          ${open ? `<div class="desc">${esc(p.d || (par ? 'Voir ' + par.n + ' : ' + par.d : ''))}${p.var ? '\n\n' + esc(p.var) : ''}</div>` : ''}</div>`;
      }).join('') + '</div>';
  } else if (ui.biblio === 'sup') {
    const list = R.SUPERIEURS.filter((s) => !q || norm(s.n + ' ' + s.titre + ' ' + (s.dom || '')).includes(q))
      .sort((a, b) => a.n.localeCompare(b.n, 'fr', { sensitivity: 'base' }));
    body = ['ange', 'demon'].map((camp) => `<h3>${camp === 'ange' ? 'Archanges' : 'Princes-démons'}</h3><div class="lst">` + list.filter((s) => s.camp === camp).map((s) => {
      const open = ui.open['s' + s.n];
      return `<div class="pow"><div class="ph"><div class="pn">${esc(s.n)} <small class="muted">${esc(s.titre)}</small></div>${s.src === 'dudule' ? '<span class="badge">Bible à Dudule</span>' : s.src === 'maison' ? '<span class="badge">Création maison</span>' : ''}<button class="btn sm ghost" data-act="toggle" data-key="s${esc(s.n)}">${open ? '–' : '+'}</button></div>
        ${s.desc ? `<p class="supdesc ${open ? '' : 'clamp'}" data-act="toggle" data-key="s${esc(s.n)}">${esc(s.desc)}</p>` : ''}
        ${open ? `${supMaj(s)}<div class="desc small">${supFiche(s)}</div>` : ''}</div>`;
    }).join('') + '</div>').join('');
  } else if (ui.biblio === 'caracs') {
    body = '<div class="lst">' + R.CARACS.map((k) => {
      const open = ui.open['c' + k.k];
      return `<div class="pow"><div class="ph"><div class="pn">${k.k === 'foi' ? 'Foi / Chance' : k.n}</div><button class="btn sm ghost" data-act="toggle" data-key="c${k.k}">${open ? '–' : '+'}</button></div>
        ${open ? caracFiche(k.k) : `<p class="small" style="margin:4px 0 0">${esc(CARAC_INFO[k.k].d)}</p>`}</div>`;
    }).join('') + '</div>';
  } else if (ui.biblio === 'talents') {
    body = ['p', 's', 'e', 'psi'].map((cat) => `<h3>${{ p: 'Principaux', s: 'Secondaires', e: 'Exotiques', psi: 'Psioniques' }[cat]}</h3><div class="lst">` + R.TALENTS.filter((t) => t.cat === cat && (!q || norm(t.n).includes(q))).map((t) =>
      `<div class="trow"><div class="tn"><b>${t.n}</b> <small class="muted">${t.car ? R.caracName(c, t.car) : 'aucune'} · ${t.inne ? 'inné' : 'acquis'} · ${{ g: 'générique', s: 'spécifique', m: 'multiple', lang: 'multiple' }[t.kind]}</small><br><small>${esc(R.TALENT_INFO[t.n] || (cat === 'psi' ? R.PSI_POUVOIRS[t.n].join(', ') : ''))}</small>${ui.open['tal' + t.n] ? talentFiche(c, t.n) : ''}</div><button class="btn sm ghost" data-act="toggle" data-key="tal${esc(t.n)}" aria-label="Détails : ${esc(t.n)}">${ui.open['tal' + t.n] ? '–' : '+'}</button></div>`).join('') + '</div>').join('');
  } else if (ui.biblio === 'armes') {
    body = R.ARMES.map(([g, list]) => `<h3>${g === 'Mains nues' ? 'Attaques au corps à corps' : g}</h3><table class="ref"><tr><th>Arme</th><th>Préc.</th><th>Puiss.</th><th>Qualités</th></tr>${list.map(([n, p, pu, qq]) => `<tr><td>${n}</td><td>${sgn(p)}</td><td>${sgn(pu)}</td><td class="small">${esc(qq)}</td></tr>`).join('')}</table>`).join('') +
      `<h3>Armures et boucliers</h3><table class="ref"><tr><th>Protection</th><th></th><th>Force min.</th><th>Qualités</th></tr>${R.ARMURES.map(([n, p, f, qq]) => `<tr><td>${n}</td><td>${p}</td><td>${f || '—'}</td><td class="small">${esc(qq)}</td></tr>`).join('')}</table>`;
  } else {
    body = renderRegles();
  }
  return `<div class="search"><div class="seg">${tabs.map(([k, l]) => `<button class="${ui.biblio === k ? 'on' : ''}" data-act="btab" data-v="${k}">${l}</button>`).join('')}</div>
    ${!['regles', 'armes', 'caracs'].includes(ui.biblio) ? `<input class="inp" id="bq" style="margin-top:8px" placeholder="Rechercher…" value="${esc(ui.q)}">` : ''}</div>
    <section class="card">${body}</section>`;
}
// Le pouvoir s'achète-t-il en PA ? (non pour les pouvoirs de mage urbain et ceux propres à un PNJ)
const hasPA = (p) => ['gen', 'ange', 'demon', 'psi', 'paien', 'special'].some((k) => p.a?.[k] != null) || Object.keys(p.a?.sup || {}).length > 0;
function accessTxt(p) {
  const a = p.a || {}; const o = [];
  if (a.gen != null) o.push('général ' + a.gen);
  if (a.ange != null) o.push('anges ' + a.ange);
  if (a.demon != null) o.push('démons ' + a.demon);
  if (a.psi != null) o.push('psioniques ' + a.psi);
  if (a.paien != null) o.push('païens ' + a.paien);
  if (a.special != null) o.push('spécial ' + a.special);
  for (const [k, v] of Object.entries(a.sup || {})) o.push(k + ' ' + v);
  if (a.inv) o.push('invariable');
  if (a.cond) o.push('condition : ' + a.cond);
  // Accès sans coût en PA : pouvoirs de mage urbain (niveau de Foi requis) et pouvoirs propres à un PNJ
  const extra = [a.mage != null ? `mage urbain de niveau ${a.mage}` : '', a.propre ? `propre à ${a.propre}` : ''].filter(Boolean);
  if (!o.length) return extra.join(', ') || '—';
  return o.join(', ') + (!a.inv ? ' PA/rang' : ' PA') + (extra.length ? ', ' + extra.join(', ') : '');
}
function renderRegles() {
  return `<h3>Table Unique-Multiple</h3>
  <div class="tum"><div class="h">abs.</div>${R.LN.slice(1).map((_, i) => `<div class="h">${i + 1 - R.COL0 >= 0 ? L(i + 1 - R.COL0) : '–'}</div>`).join('')}
  <div class="h">LN</div>${R.LN.slice(1).map((v) => `<div>${v}</div>`).join('')}
  <div class="h">rel.</div>${R.LN.slice(1).map((_, i) => `<div>${sgn((i + 1 - 9) / 2).replace('.', ',')}</div>`).join('')}</div>
  <p class="small">Lancer un <b>d66+6</b> : les deux premiers dés forment le résultat (dizaines, unités), le dé blanc est le <b>RU</b>. Réussite si le résultat est inférieur ou égal au seuil.</p>
  <h3>Difficultés</h3><table class="ref">${R.DIFFICULTES.map((d) => `<tr><td>${d.n}</td><td>${d.s == null ? (d.k === 'triviale' ? 'seuil 66' : 'échec automatique') : sgn(d.s) + ' colonnes'}</td></tr>`).join('')}</table>
  <p class="small">Au-delà de 6+, les malus réduisent d'abord le niveau jusqu'à 6+. Règle d'or : jamais plus de 10 colonnes de bonus cumulées (sauf une source unique).</p>
  <h3>Marge de réussite</h3>
  <p class="small">MR = RU + niveau (modifié, sans les « + »). Double (les deux premiers dés identiques) : + Chance/Foi. Triple : + 2 × Chance/Foi. Prise de risque : décaler volontairement de 1 à niveau colonnes vers la gauche, ajouté à la MR en cas de réussite.</p>
  <table class="ref"><tr><td>1–3</td><td>Réussite faible</td></tr><tr><td>4–6</td><td>Réussite moyenne</td></tr><tr><td>7–9</td><td>Réussite forte</td></tr><tr><td>10+</td><td>Réussite exceptionnelle</td></tr></table>
  <p class="small">Échec : RU 1–3 faible, 4–5 fort, 6 catastrophe. <b>111</b> : Dieu intervient (réussite critique des anges avec RU 12, échec terrible des démons). <b>666</b> : Satan s'en mêle (réussite des démons avec RU 8, échec des anges).</p>
  <h3>Tests opposés et résistés</h3>
  <p class="small">Opposé : différence de niveaux sur la ligne relative (≥ 5 : on bloque aux extrémités). Résisté : chacun fait un test standard ; si les deux réussissent, MR finale = MR attaquant – MR défenseur.</p>
  <p class="small muted">Exemple : Régis (Discrétion 4+) passe derrière un garde (Perception 3). Les « + » valent 0,5 : 4,5 – 3 = +1,5 sur la ligne relative, soit un seuil de 53. Le MJ peut garder secret le score du PNJ.</p>
  <h3>Combat</h3>
  <p class="small"><b>Initiative</b> : jet au premier tour seulement, ensuite on joue chacun son tour dans le sens des aiguilles d'une montre. Le MJ choisit la caractéristique ou le talent selon la situation : Agilité en général, Volonté si le combat s'ouvre sur une attaque mentale, Perception sur une attaque à distance, un trait comme Survie (Jungle) selon le terrain…</p>
  <table class="ref">
    <tr><td>Duel</td><td>Jet d'Agilité opposé.</td></tr>
    <tr><td>Surprise des deux camps</td><td>Agilité Très difficile au premier tour. En cas d'échec, on ne joue pas ce tour et il faut réussir un test d'Agilité Difficile au deuxième tour pour agir.</td></tr>
    <tr><td>Embuscade</td><td>Les victimes font un test de Perception opposé à la Discrétion des embusqués (le moins discret du groupe). En cas d'échec, elles ne jouent pas ce tour et doivent réussir un test d'Agilité Difficile au deuxième tour pour agir.</td></tr>
  </table>
  <p class="small"><b>Actions du tour</b> : déplacement, attaque, activation de pouvoir (pas de jet sauf si le pouvoir le précise). On peut se déplacer en attaquant ou en utilisant un pouvoir, avec un malus selon la situation : –4 colonnes au tir ; une charge donne –2 colonnes, ou +2 colonnes avec une arme « adaptée à la charge ».</p>
  <p class="small"><b>Attaque</b> : l'attaquant fait un test de son talent (la précision de l'arme décale les colonnes), le défenseur un jet de défense. <b>MR de résolution</b> = MR de l'attaquant – MR du défenseur ; l'attaque touche si elle vaut 0 ou plus.</p>
  <table class="ref"><tr><th>Attaque</th><th>Dégâts finaux</th></tr>
    <tr><td>Corps à corps</td><td>MR de résolution + Force – Protection du défenseur</td></tr>
    <tr><td>Arme de contact</td><td>MR de résolution + Force + Puissance de l'arme – Protection du défenseur</td></tr>
    <tr><td>Arme à distance</td><td>MR de résolution + Puissance de l'arme – Protection du défenseur</td></tr></table>
  <p class="small">On compare les dégâts aux seuils de blessure du défenseur (BL, BG, BF, MS) et on coche la ligne correspondante. Une créature surnaturelle peut survivre à une mort subite en réussissant un test de Force.</p>
  <table class="ref"><tr><th>Blessure</th>${Object.keys(R.BLESSURES).map((k) => `<th>${k}</th>`).join('')}</tr>
    <tr><td>Perte de PF</td>${Object.entries(R.BLESSURES).map(([k, b]) => `<td>${k === 'MS' ? 'mort ou ' + b.pf : b.pf}</td>`).join('')}</tr>
    <tr><td>Malus</td>${Object.values(R.BLESSURES).map((b) => `<td>${b.malus ? b.malus + ' col.' : '–'}</td>`).join('')}</tr></table>
  <p class="small">Un ange ou un démon perd des points de fatigue (PF) à chaque nouvelle blessure ; à 0 PF, c'est l'inconscience.</p>
  <h3>Grades</h3><table class="ref"><tr><th>Grade</th><th>Caracs</th><th>Talents</th><th>Pouvoirs</th><th>PP</th></tr>${R.GRADES.map((g) => `<tr><td>${g.g}</td><td>${L(g.car)}</td><td>${L(g.tal)}</td><td>${L(g.pow)}</td><td>${g.pp}</td></tr>`).join('')}</table>`;
}

// ================= Lanceur de dés =================
let rollState = null;
// Attaque et défense : test résisté (livre de règles p. 42) — ni jet opposé ni difficulté, seulement des colonnes
const COMBAT_KINDS = ['attaque', 'defense', 'resiste'];
// Situations d'attaque du livre (p. 42) : décalages de colonnes à cocher
const SIT = {
  charge: { n: 'Charge', v: -2 }, chargeA: { n: 'Charge (arme adaptée)', v: 2 },
  mouv: { n: 'Tir en mouvement', v: -4 }, sansdef: { n: 'Adversaire sans défense', v: 4 },
};
// Situations possibles selon l'arme : charge au contact (+2 si « Adaptée à la charge »), tir en mouvement à distance
function weaponSits(w) {
  if (!w) return Object.keys(SIT);
  if (!w.melee) return ['mouv', 'sansdef'];
  const adapted = /adaptée à la charge/i.test(w.q || '') || /(^|\s)(lance|baïonnette|hallebarde|hast|pique)/i.test(w.n || '');
  return [adapted ? 'chargeA' : 'charge', 'sansdef'];
}
const fxShift = (s) => (s.fx || []).reduce((t, f) => t + (f.si && !f.on ? 0 : f.v || 0), 0);
const sitShift = (s) => (s.sit || []).reduce((t, k) => t + (SIT[k]?.v || 0), 0);
const NOBODY = { type: 'humain', car: { fo: 4, ag: 4, pe: 4, vo: 4, pr: 4, foi: 4 }, blessures: [] }; // lancer sans personnage (écran MJ)
function openRoll(opts) {
  const c = C();
  rollState = {
    label: opts.label, r: opts.r ?? 4, levels: opts.levels || null, shift: 0, diff: 'difficile', risk: 0, prec: opts.prec || 0, hint: opts.hint || '',
    opp: !!opts.opp, oppR: 4, wound: opts.wound !== false, result: null, after: opts.after || null, free: !!opts.free, kind: opts.kind || 'test',
    char: opts.char || null, sit: [], sits: opts.sits || Object.keys(SIT),
    opts: opts.opts || null, opt: null, // option payante d'une attaque (Arts martiaux)
    unique: !!opts.unique, done: opts.done || null, rate: opts.rate || '', parent: opts.parent || null, // jet lancé une fois ; done(res) à l'issue ; parent : attaque d'où il vient
    next: opts.next || null, nextOk: opts.nextOk || '', nextRate: opts.nextRate || '', // bouton de suite, selon l'issue
    fx: opts.fx || [], // effets de pouvoirs appliqués d'office (v : colonnes ; la précision est déjà dans prec)
  };
  if (rollState.levels) rollState.r = rollState.levels[rollState.levels.length - 1][1];
  showRoll();
}
function showRoll() {
  const s = rollState; const c = s.char || C() || NOBODY;
  const wm = s.wm ?? R.woundMalus(c); // jet unique déjà lancé : malus du moment du jet
  const malus = s.wound ? wm : 0;
  const diff = R.DIFFICULTES.find((d) => d.k === s.diff);
  const totalShift = (diff.s || 0) + s.shift + s.prec + malus + sitShift(s) + fxShift(s);
  let seuilInfo;
  if (s.opp) seuilInfo = R.seuilOppose(s.r + s.shift + s.prec + malus + fxShift(s) - s.oppR, s.risk);
  else if (s.diff === 'triviale') seuilInfo = 66;
  else if (s.diff === 'impossible') seuilInfo = null;
  else seuilInfo = R.seuilStandard(s.r, totalShift, s.risk).seuil;
  const res = s.result;
  let out = '';
  const camp = R.typeOf(c).camp;
  if (slot.slotOn()) {
    s.tag ||= slot.tagline(R.typeOf(vue(c)).camp);
    out = slot.machine({ dice: res?.dice, spin: !!s.spin, tag: s.tag, fx: s.spin ? null : slot.outcome(res, camp) });
  }
  if (res && !s.spin) {
    const rate = typeof s.rate === 'function' ? s.rate() : s.rate; // conséquence d'un échec
    const cls = res.divin && (res.ok !== undefined) && (res.divin === 'unique' ? R.typeOf(c).camp === 'ange' : R.typeOf(c).camp === 'demon') ? 'divin' : res.ok ? 'ok' : 'ko';
    // Avec le bandit manchot, le bandeau de la machine dit déjà Réussite ou Échec
    out = (out || `<div class="dice">${res.dice.map((d, i) => `<div class="die roll ${['', 'd2', 'u'][i]}">${d}</div>`).join('')}</div>
      <div class="verdict ${cls}">${res.divin === 'unique' ? '111 — Dieu s\'en mêle ! ' : res.divin === 'bete' ? '666 — le Nombre de la Bête ! ' : ''}${res.ok ? 'Réussite' : 'Échec'}</div>`) + `
      <div class="vsub">Résultat ${res.res} / seuil ${s.secret != null ? 'secret' : res.seuil ?? '×'} · RU ${res.ru}${res.triple ? ' · TRIPLE' : res.double ? ' · double' : ''}</div>
      <div class="vsub" style="color:#fff;font-size:17px;margin-top:4px">${res.ok ? `MR <b>${res.mr}</b> — ${R.MR_TXT(res.mr)}` : R.ECHEC_TXT(res.ru)}</div>
      ${res.ok && s.after ? `<div class="vsub" style="margin-top:6px">${s.after(res)}</div>` : ''}${!res.ok && rate ? `<div class="vsub" style="margin-top:6px">${esc(rate[0].toUpperCase() + rate.slice(1))}.</div>` : ''}
      ${(res.ok ? s.nextOk : s.nextRate) ? `<button class="btn pri" style="margin-top:8px" data-ract="next">${esc(res.ok ? s.nextOk : s.nextRate)}</button>` : ''}${s.parent ? '<button class="btn sm" style="margin-top:8px" data-ract="retour">Revenir à l’attaque</button>' : ''}`;
  }
  const lvlSel = s.levels ? `<div class="seg" style="margin-bottom:10px">${s.levels.map(([lab, r]) => `<button class="${s.r === r ? 'on' : ''}" data-ract="lvl" data-v="${r}">${esc(lab)} ${L(r)}</button>`).join('')}</div>` : '';
  // Difficulté : sélecteur ‹ › et barre de progression (de Triviale à Impossible)
  const di = R.DIFFICULTES.findIndex((d) => d.k === s.diff);
  const diffCtl = `<div class="rt-car"><button data-ract="dstep" data-v="-1" ${di <= 0 ? 'disabled' : ''} aria-label="Plus facile">‹</button><b>${esc(diff.n)}</b><button data-ract="dstep" data-v="1" ${di >= R.DIFFICULTES.length - 1 ? 'disabled' : ''} aria-label="Plus difficile">›</button></div>
    <div class="rt-bar">${R.DIFFICULTES.map((d, i) => `<i class="${i <= di ? 'on' : ''}" data-ract="diff" data-v="${d.k}" title="${esc(d.n)}"></i>`).join('')}</div>`;
  // Ajustements (repliés) : modificateur, prise de risque, malus de blessure ; résumé quand quelque chose est réglé
  const combat = COMBAT_KINDS.includes(s.kind);
  const adjSum = [s.shift ? `Mod ${sgn(s.shift)}` : '', s.risk ? `Risque ${s.risk}` : '', s.prec ? `Précision ${sgn(s.prec)}` : '', wm && s.wound ? `Blessures ${wm}` : ''].filter(Boolean).join(' · ') || 'aucun';
  const toggle = (act, on) => `<button class="rt-sw ${on ? 'on' : ''}" data-ract="${act}" role="switch" aria-checked="${on}"><span></span></button>`;
  const stepper = (act, val) => `<span class="stepper"><button data-ract="${act}" data-v="-1">–</button><b>${val}</b><button data-ract="${act}" data-v="1">+</button></span>`;
  // Seuil de base : niveau et difficulté seuls (sans modificateur, prise de risque ni blessure)
  const base = combat ? R.seuilStandard(s.r, 0).seuil : s.opp ? R.seuilOppose(s.r - s.oppR) : s.diff === 'triviale' ? 66 : s.diff === 'impossible' ? null : R.seuilStandard(s.r, diff.s || 0).seuil;
  dlg.innerHTML = `<div class="dlg-h"><h2>${esc(s.label)}</h2><button class="ibtn" data-ract="close">${icon('x')}</button></div>
  <div class="dlg-b rt">
    ${lvlSel}
    <div class="rt-row"><span>Niveau</span>${s.free ? stepper('r', L(s.r)) : `<b class="rt-lvl">${L(s.r)}</b>`}</div>
    ${combat ? `<div class="small muted">${s.hint ? esc(s.hint) : s.kind === 'attaque' ? 'Test résisté : le défenseur fait ensuite son jet de Défense, sa MR est retranchée.' : 'Test résisté : ta MR de Défense est retranchée à celle de l’attaquant.'}</div>`
      : `${s.hint ? `<div class="small muted">${esc(s.hint)}</div>` : ''}<div class="rt-row"><span>Jet opposé</span>${toggle('opp', s.opp)}</div>
    ${s.opp ? `<div class="rt-row"><span>Niveau adverse</span>${stepper('oppR', L(s.oppR))}</div>` : `<div class="rt-lab">Difficulté</div>${diffCtl}`}`}
    ${s.fx.some((f) => !f.si) ? `<div class="rt-lab">Effets actifs</div>${fxLine(s.fx.filter((f) => !f.si).map((f) => `${esc(f.n)} : ${esc(f.txt || sgn(f.v))}`))}` : ''}
    ${s.fx.some((f) => f.si) ? `<div class="rt-lab">Pouvoirs, selon la situation</div><div class="rt-chips">${s.fx.map((f, i) => (f.si ? `<button class="${f.on ? 'on' : ''}" data-ract="fxon" data-v="${i}" aria-pressed="${!!f.on}">${esc(f.n)} : ${esc(f.si)} <b>${sgn(f.v)}</b></button>` : '')).join('')}</div>` : ''}
    ${s.opts ? `<div class="rt-lab">Option, une seule, payée au lancer</div><div class="rt-chips">${s.opts.map((o) => `<button class="${s.opt === o.k ? 'on' : ''}" data-ract="opt" data-v="${o.k}" title="${esc(o.txt)}">${esc(o.n)} <b>${o.pp} PP</b></button>`).join('')}</div>` : ''}
    ${s.kind === 'attaque' ? `<div class="rt-lab">Situation</div><div class="rt-chips">${Object.entries(SIT).filter(([k]) => s.sits.includes(k)).map(([k, x]) => `<button class="${s.sit.includes(k) ? 'on' : ''}" data-ract="sit" data-v="${k}">${esc(x.n)} <b>${sgn(x.v)}</b></button>`).join('')}</div>` : ''}
    <button class="rt-row rt-adj" data-ract="adj"><span>Ajustements</span><span class="muted">${esc(adjSum)} <i class="rt-chev ${s.adjOpen ? 'open' : ''}">⌄</i></span></button>
    ${s.adjOpen ? `<div class="rt-adjb">
      <div class="rt-row"><span>${combat ? 'Bonus de manœuvre' : 'Modificateur'} <small class="muted">${combat ? 'jusqu’à +3 sans justifier' : 'colonnes'}</small></span>${stepper('shift', sgn(s.shift))}</div>
      <div class="rt-row"><span>Prise de risque <small class="muted">max ${R.lvlInt(s.r)}</small></span>${stepper('risk', s.risk)}</div>
      ${wm ? `<div class="rt-row"><span>Malus des blessures <small class="muted">${wm}</small></span>${toggle('wound', s.wound)}</div>` : ''}
      ${s.prec ? `<div class="small muted">Précision de l'arme : ${sgn(s.prec)} colonne(s), toujours appliquée</div>` : ''}
    </div>` : ''}
    ${out}
  </div>
  <div class="dlg-f rt-foot">
    <div class="rt-seuil"><small>Seuil</small><b>${s.secret != null ? '?' : seuilInfo ?? '×'}</b></div>
    <span class="rt-detail">Base ${base ?? '×'} · Mod ${sgn(s.shift + s.prec + sitShift(s) + fxShift(s) + (s.wound ? wm : 0))} · Risque ${s.risk}</span>
    ${slot.slotOn() ? '' : `<button class="btn pri" data-ract="go">${icon('die')} Lancer d66+6</button>`}
  </div>`;
  if (!dlg.open) dlg.showModal();
}
function doRoll() {
  const s = rollState; const c = s.char || C() || NOBODY;
  if (s.unique && s.result) return toast('Ce jet est déjà lancé');
  s.vic = 0; s.prot2 = false; s.des = null; s.gain = null; s.pris = null; // attaque mentale ou spirituelle
  s.bilan = null; // nouvelle attaque : ses pouvoirs d'après coup sont de nouveau disponibles
  const opt = s.opts?.find((o) => o.k === s.opt);
  if (opt && !s.char) { // le MJ qui lance pour un joueur ne touche pas à ses PP
    if (!RW.payPP(c, opt.pp)) return toast(`Il faut ${opt.pp} PP pour ${opt.n}`);
    commit(); toast(`${opt.n} : –${opt.pp} PP (reste ${c.ppCur})`);
  }
  const malus = s.wound ? R.woundMalus(c) : 0;
  const diff = R.DIFFICULTES.find((d) => d.k === s.diff);
  let totalShift = (diff.s || 0) + s.shift + s.prec + malus + sitShift(s) + fxShift(s);
  if (s.secret) totalShift += s.secret; // avis de l'administration sur une invocation
  let seuil, eff;
  if (s.opp) { seuil = R.seuilOppose(s.r + s.shift + s.prec + malus + fxShift(s) - s.oppR, s.risk); eff = s.r + s.shift + s.prec + malus + fxShift(s); }
  else if (s.diff === 'triviale') { seuil = 66; eff = s.r; }
  else if (s.diff === 'impossible') { seuil = null; eff = s.r; }
  else { const x = R.seuilStandard(s.r, totalShift, s.risk); seuil = x.seuil; eff = x.eff; }
  s.result = R.resolve(R.rollD666(), { seuil, mrLevel: R.lvlInt(eff), risk: s.risk, foi: carJ(c, 'foi'), camp: R.typeOf(c).camp });
  if (s.unique) s.wm = R.woundMalus(c);
  s.done?.(s.result);
  const finis = s.fx.filter((f) => f.once && (!f.si || f.on)); // effets valables pour un seul jet
  if (finis.length && !s.char && C()) { const ch = C(); ch.effets = (ch.effets || []).filter((e) => !finis.some((f) => f.n === e.n)); s.fx = s.fx.map((f) => (finis.includes(f) ? { ...f, once: false } : f)); commit(); const a = finis.find((f) => f.apres); if (a) toast(a.apres); } // la page derrière la fenêtre de jet se met à jour
  if (!slot.slotOn()) { showRoll(); return slot.celebrate(null, slot.outcome(s.result, R.typeOf(c).camp)); }
  // Bandit manchot : les rouleaux tournent, puis le verdict s'affiche
  // La machine (puis le verdict) reste visible même quand la fenêtre défile (petit écran, ajustements ouverts)
  const reveal = (sel) => dlg.querySelector(sel)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  s.spin = true; slot.sfx.unlock(); slot.sfx.pull(); showRoll(); reveal('.slot');
  slot.spin(dlg, () => {
    if (rollState !== s || !dlg.open) return;
    s.spin = false; showRoll();
    // Jusqu'au verdict et à la MR : selon la mise en page, c'est le contenu ou la fenêtre entière qui défile
    const body = dlg.querySelector('.dlg-b'); const box = body && body.scrollHeight > body.clientHeight ? body : dlg;
    box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    slot.celebrate(dlg, slot.outcome(s.result, R.typeOf(c).camp));
  });
}
function freeRoll() {
  const roll = (n) => Array.from({ length: n }, R.d6);
  const show = (title, html) => {
    dlg.innerHTML = `<div class="dlg-h"><h2>Dés</h2><button class="ibtn" data-ract="close">${icon('x')}</button></div>
    <div class="dlg-b"><div class="seg">${['1d6', '2d6', 'd66', 'd666', 'Test'].map((k) => `<button data-fr="${k}">${k}</button>`).join('')}</div>${html || ''}</div>`;
    if (!dlg.open) dlg.showModal();
  };
  show('Dés');
  dlg.onclick = (e) => {
    const b = e.target.closest('[data-fr]');
    if (b) {
      const k = b.dataset.fr;
      if (k === 'Test') { dlg.onclick = null; openRoll({ label: 'Test libre', r: 4, free: true }); return; }
      if (dlg.querySelector('.slot.spinning')) return;
      const d = roll({ '1d6': 1, '2d6': 2, d66: 2, d666: 3 }[k]);
      const total = k === '2d6' ? d[0] + d[1] : k === '1d6' ? d[0] : d.join('');
      const cls = k === '1d6' ? ['u'] : k === '2d6' ? ['u', 'u'] : ['', 'd2', 'u'];
      const res = k === 'd666' ? { dice: d, divin: d.join('') === '111' ? 'unique' : d.join('') === '666' ? 'bete' : null, triple: d[0] === d[1] && d[1] === d[2], double: d[0] === d[1] && d[1] !== d[2] }
        : { dice: d, double: d.length === 2 && d[0] === d[1] };
      const fin = () => show('Dés', `${slot.slotOn() ? slot.machine({ dice: d, n: d.length, tag: 'Dés libres', fx: slot.outcome(res), lever: `data-fr="${k}"`, cls }) : `<div class="dice">${d.map((x, i) => `<div class="die roll ${['', 'd2', 'u'][i]}">${x}</div>`).join('')}</div>`}<div class="verdict">${k} = ${total}</div>`);
      if (!slot.slotOn()) return fin();
      slot.sfx.unlock(); slot.sfx.pull();
      show('Dés', slot.machine({ dice: d, n: d.length, spin: true, tag: 'Dés libres', lever: `data-fr="${k}"`, cls }));
      slot.spin(dlg, () => { if (!dlg.open) return; fin(); slot.celebrate(dlg, slot.outcome(res)); });
      return;
    }
    if (e.target.closest('[data-ract="close"]')) { dlg.close(); dlg.onclick = null; }
  };
}

// ================= Progression (dépense de PA) =================
function progQuote(c, kind, key) { return R.progQuote(c, kind, key); }
function buy(kind, key, { silent = false } = {}) {
  const c = C();
  const q = R.progQuote(c, kind, key);
  if (!q || !q.ok) return false;
  const entry = R.applyBuy(c, kind, key, q);
  c.pa.log.push({ t: Date.now(), cost: q.cost, ...entry });
  if (!silent) commit();
  return true;
}
function undoPA() {
  const c = C(); const e = c.pa.log.pop(); if (!e) return;
  if (e.gain) c.pa.total -= e.gain;
  else {
    c.pa.spent -= e.cost;
    const k = e.kind, key = e.key;
    if (k === 'car') c.car[key]--;
    else if (k === 'pp') { c.ppBonus--; c.ppCur = Math.min(c.ppCur ?? 0, R.ppMax(c)); }
    else if (k === 'tal') c.tal[key].r--;
    else if (k === 'spe') c.tal[key].sr--;
    else if (k === 'multi') c.multi[key].r--;
    else if (k === 'pow') c.pouvoirs[key].r--;
    else if (k === 'newpow') c.pouvoirs.splice(key, 1);
    if (e.credit) c.secCredit = (c.secCredit || 0) - e.credit;
  }
  commit();
}

// ================= Édition libre / création =================
function adjust(kind, key, d) {
  const c = C();
  const crea = ui.mode === 'crea';
  if (kind === 'car') {
    const min = ['ange', 'demon', 'combat', 'renegat_a', 'renegat_d'].includes(c.type) && crea ? 3 : 0;
    c.car[key] = Math.max(min, c.car[key] + d);
  } else if (kind === 'pp') c[crea ? 'ppAchat' : 'ppBonus'] = Math.max(0, (+c[crea ? 'ppAchat' : 'ppBonus'] || 0) + d);
  else if (kind === 'tal') {
    const t = (c.tal[key] ||= { r: 0 });
    t.r = Math.max(0, (+t.r || 0) + d);
    if (t.spe && t.r > (+t.sr || 0)) t.sr = t.r;
    if (!t.r && !t.spe && R.talentDef(key)?.cat !== 'e' && R.talentDef(key)?.cat !== 'psi') delete c.tal[key];
  } else if (kind === 'spe') {
    const t = (c.tal[key] ||= { r: 0 });
    t.sr = Math.max(+t.r || 0, (+t.sr || 0) + d);
  } else if (kind === 'multi') {
    const m = c.multi[key];
    m.r = (+m.r || 0) + d;
    if (m.r < 0) c.multi.splice(key, 1);
  } else if (kind === 'pow') {
    const p = c.pouvoirs[key];
    p.r = Math.max(2, p.r + d);
  }
  commit();
}

// ================= Dialogues divers =================
function dialog(title, body, foot = '') {
  dlg.onclick = null;
  dlg.innerHTML = `<div class="dlg-h"><h2>${title}</h2><button class="ibtn" data-dact="close">${icon('x')}</button></div><div class="dlg-b">${body}</div>${foot ? `<div class="dlg-f">${foot}</div>` : ''}`;
  if (!dlg.open) {
    dlg.showModal();
    dlg.querySelector('.dlg-b input[placeholder^="Rechercher"]')?.focus(); // fenêtre avec recherche : on peut taper tout de suite
  }
}
const closeDlg = () => { dlg.close(); dlg.onclick = null; };
// L'évènement « close » est envoyé en différé : quand une fenêtre se ferme et qu'une autre s'ouvre aussitôt
// (menu → confirmation), la nouvelle recevrait la fermeture de l'ancienne. On ignore donc toute fermeture
// arrivée alors que la fenêtre est de nouveau ouverte.
function onRealClose(fn) {
  const h = () => { if (dlg.open) return; dlg.removeEventListener('close', h); fn(); };
  dlg.addEventListener('close', h);
}
function ask(title, label, val = '') {
  return new Promise((resolve) => {
    dialog(title, `<div class="field"><label>${label}</label><input id="ask-in" value="${esc(val)}"></div>`, `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="ask-ok">OK</button>`);
    const inp = dlg.querySelector('#ask-in'); inp.focus(); inp.select();
    const ok = () => { const v = inp.value; closeDlg(); resolve(v); };
    dlg.querySelector('#ask-ok').onclick = ok;
    inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
    onRealClose(() => resolve(null));
  });
}
function confirmDlg(title, txt) {
  return new Promise((resolve) => {
    dialog(title, `<p>${txt}</p>`, `<button class="btn" data-dact="close">Non</button><button class="btn pri" id="cf-ok">Oui</button>`);
    dlg.querySelector('#cf-ok').onclick = () => { closeDlg(); resolve(true); };
    onRealClose(() => resolve(false));
  });
}

function chooseList(title, items, onPick, opts = {}) {
  let q = '';
  const draw = () => {
    const list = items.filter((it) => !q || norm(it.label + ' ' + (it.sub || '')).includes(norm(q)));
    dialog(title, `${opts.search !== false ? `<input class="inp" id="cl-q" placeholder="Rechercher…" value="${esc(q)}" style="margin-bottom:8px">` : ''}
      ${list.slice(0, 200).map((it, i) => `<button class="choice" data-pick="${items.indexOf(it)}"><span><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></button>`).join('') || '<div class="empty">Rien</div>'}`);
    const inp = dlg.querySelector('#cl-q');
    if (inp) { inp.oninput = () => { q = inp.value; const pos = inp.selectionStart; draw(); const n = dlg.querySelector('#cl-q'); n.focus(); n.setSelectionRange(pos, pos); }; }
    dlg.onclick = (e) => {
      if (e.target.closest('[data-dact="close"]')) return closeDlg();
      const b = e.target.closest('[data-pick]');
      if (b) { closeDlg(); onPick(items[+b.dataset.pick]); }
    };
  };
  draw();
}

function addPowerDialog() {
  const c = C();
  const pool = R.POUVOIRS.filter((p) => !p.multi);
  const runes = c.type === 'paien' ? R.RUNE_DEFS.filter((r) => !c.pouvoirs.some((p) => p.n === r.n)) : [];
  const items = runes.map((p) => ({ p, label: p.n, sub: `${p.a.paien} PA · héros viking, à la place des pouvoirs — ${p.d}` })).concat(pool.map((p) => ({
    p, label: p.n, sub:`${R.powerAccessible(c, p) ? '' : '[accès restreint] '}${hasPA(p) ? `${R.powerUnitCost(c, p)} PA${p.a?.inv ? '' : '/rang'} · ` : `${accessTxt(p)} · `}${p.nat} · ${p.act}${p.s || R.powerDef(p.parent)?.s ? ' — ' + (p.s || R.powerDef(p.parent).s) : ''}`,
  })).sort((a, b) => (R.powerAccessible(c, b.p) - R.powerAccessible(c, a.p)) || a.label.localeCompare(b.label, 'fr')));
  chooseList(runes.length ? 'Ajouter une rune ou un pouvoir' : 'Ajouter un pouvoir', items, ({ p }) => {
    const inv = !!p.a?.inv;
    const np = { n: p.n, r: inv ? 0 : 2 };
    if (isProg()) {
      const cost = R.powerUnitCost(c, p) * (inv ? 1 : 2);
      const av = R.paAvail(c);
      if (admOn(c)) return toast('Un nouveau pouvoir se demande à l’administration (page Mes demandes)');
      if (cost > av) return toast(`Il faut ${cost} PA (${av} disponibles)`);
      c.pouvoirs.push(np);
      c.pa.spent += cost; c.pa.log.push({ t: Date.now(), cost, kind: 'newpow', key: c.pouvoirs.length - 1, label: `Nouveau pouvoir : ${p.n}` });
    } else c.pouvoirs.push(np);
    commit();
  });
}

function weaponDialog() {
  const c = C();
  const items = [];
  for (const [g, list] of R.ARMES) if (g !== 'Mains nues') for (const [n, prec, puis, q] of list) items.push({ label: n, sub: `${g} · préc. ${sgn(prec)} · puiss. ${sgn(puis)}${q ? ' · ' + q : ''}`, g, n, prec, puis, q });
  for (const p of c.pouvoirs) { const d = R.powerDef(p.n); if (d && /attaque physique/.test(d.q || '')) { const m = d.q.match(/précision ([+\-–]\d)/); items.unshift({ label: p.n + ' (pouvoir)', sub: d.q, pouvoir: p.n, prec: m ? +m[1].replace('–', '-') : 0, puis: 0, q: d.q }); } }
  items.push({ label: 'Arme personnalisée…', custom: true });
  chooseList('Ajouter une arme', items, async (it) => {
    let w;
    if (it.custom) {
      const n = await ask('Arme', 'Nom'); if (!n) return;
      w = { n, talent: 'Combat', spe: '', prec: 0, puis: 0, melee: true, q: '' };
    } else if (it.pouvoir) {
      w = { n: it.label, talent: 'Tir', pouvoir: it.pouvoir, prec: it.prec, puis: 0, melee: false, q: it.q + ' (puissance = niveau + X)' };
    } else {
      const melee = R.MELEE_GROUPS.includes(it.g);
      const talent = melee ? 'Combat' : 'Tir';
      const spe = it.g.toLowerCase();
      w = { n: it.n, talent, spe, prec: it.prec, puis: it.puis, melee, q: it.q };
    }
    c.armes.push(w); commit();
    editWeapon(c.armes.length - 1);
  });
}
function editWeapon(i) {
  const c = C(); const w = c.armes[i];
  dialog('Arme', `<div class="grid g2">
    ${F.text('n', 'Nom', w.n, 'full')}
    ${F.select('talent', 'Talent', w.talent, ['Combat', 'Corps à corps', 'Tir'])}
    ${F.text('spe', 'Spécialité (si elle correspond à la tienne)', w.spe)}
    ${F.num('prec', 'Précision', w.prec)}${F.num('puis', 'Puissance', w.puis)}
    ${F.select('melee', 'Ajouter la Force', w.melee ? '1' : '0', [['1', 'Oui (contact)'], ['0', 'Non (distance)']])}
    ${F.text('q', 'Qualités', w.q, 'full')}</div>
    <p class="small muted">Ta spécialité : Combat ${esc(c.tal.Combat?.spe || '—')}, Tir ${esc(c.tal.Tir?.spe || '—')}.</p>`,
  `<button class="btn pri" id="w-ok">OK</button>`);
  dlg.querySelector('#w-ok').onclick = () => {
    const v = (n) => dlg.querySelector(`[name="${n}"]`).value;
    Object.assign(w, { n: v('n'), talent: v('talent'), spe: v('spe'), prec: +v('prec') || 0, puis: +v('puis') || 0, melee: v('melee') === '1', q: v('q') });
    closeDlg(); commit();
  };
}
function armorDialog() {
  const c = C();
  const items = R.ARMURES.map(([n, p, f, q]) => ({ label: n, sub: `protection ${p}${f ? ' · Force min. ' + f : ''} · ${q}`, n, p, f, q }));
  items.push({ label: 'Protection personnalisée…', custom: true });
  chooseList('Protection', items, async (it) => {
    if (it.custom) { const n = await ask('Protection', 'Nom'); if (!n) return; const p = await ask('Protection', 'Valeur de protection', '1'); c.armures.push({ n, p: +p || 0, q: '' }); }
    else c.armures.push({ n: it.n, p: it.p, fmin: it.f, q: it.q });
    commit();
  }, { search: false });
}

// Types de coup : protections de pouvoir qui comptent, et immunité qui divise les dégâts par deux
const COUPS = {
  solide: ['Solide (arme, balle, choc)', /solides/],
  metal: ['Arme en métal (lame, balle)', /solides|métal/],
  contondant: ['Contondant (poing, matraque)', /solides|contondantes/],
  feu: ['Feu, chaleur', /énergie|feu/, 'Immunité contre le feu'],
  froid: ['Froid', /énergie|froid/, 'Immunité contre le froid'],
  glace: ['Glace', /solides|glace/, 'Immunité contre le froid'],
  acide: ['Acide', /toute/, 'Immunité contre l\'acide'],
  elec: ['Électricité', /énergie|électricité/, 'Immunité contre l\'électricité'],
  eau: ['Eau', /toute/],
  autre: ['Autre énergie (lumière, son)', /énergie/],
};
const GRAV = ['BL', 'BG', 'BF', 'MS'];
// Pouvoirs actifs qu'un coup d'au moins une BG fait cesser 1d6 secondes ; « cran » : la blessure est réduite d'un cran
const COUPE = { 'Couche de glace': [['feu'], true], 'Tourbillon de feu': [['froid', 'glace', 'eau'], true], 'Peau acide': [['eau'], false] };
const finFx = (c, l) => { c.effets = (c.effets || []).filter((e) => !l.includes(e.n)); };
function hitDialog() {
  const c = C(); const a = R.annexes(c);
  const armor = c.armures.filter((x) => x.portee !== false && !/bouclier/i.test(x.n + x.q)).reduce((s, x) => s + (+x.p || 0), 0);
  const pfx = protFx(c); // pouvoirs de protection actifs : cochés d'office selon le type du coup
  const contact = activeFx(c).filter((f) => f.touche);
  dialog('Encaisser un coup', `<div class="grid g2">${F.num('dmg', 'Niveau de dommage reçu', '')}${F.num('prot', 'Protection à retirer', armor)}${F.select('type', 'Type de coup', 'solide', Object.entries(COUPS).map(([k, x]) => [k, x[0]]))}${F.text('note', 'Localisation, arme…', '')}</div>
    ${pfx.length ? `<div class="fx-chk"><div class="small muted">Armure portée : ${armor}. Pouvoirs actifs (décoche ceux qui ne protègent pas contre ce coup) :</div>${pfx.map((f, i) => `<label class="chk"><input type="checkbox" data-fxp="${i}"> ${esc(f.n)} +${f.prot} <span class="muted">(${esc(f.vs)})</span></label>`).join('')}</div>` : ''}
    <label class="chk" id="hit-nat" style="margin-top:8px" hidden><input type="checkbox" name="nat"> Origine naturelle (pas un pouvoir)</label>
    <div id="hit-res" class="verdict" style="margin-top:10px"></div><div id="hit-why" class="small" style="text-align:center"></div>
    ${contact.length ? `<p class="small">Si l’agresseur t’a touché à mains nues, il subit : ${contact.map((f) => `${esc(f.n)}, niveau de dommage <b>${f.touche}</b>`).join(' ; ')}.</p>` : ''}
    <p class="small muted">Seuils : BL ${a.bl}, BG ${a.bg}, BF ${a.bf}, MS ${a.ms}. Couverture partielle : armure ignorée sur un double ou un triple ; importante : sur un triple.</p>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="hit-champ" hidden>Tester le champ</button><button class="btn pri" id="hit-ok">Appliquer</button>`);
  const q = (x) => dlg.querySelector(x); const sel = () => [...dlg.querySelectorAll('[data-fxp]:checked')].map((y) => pfx[+y.dataset.fxp]);
  const setProt = () => { q('[name=prot]').value = armor + sel().reduce((t, f) => t + f.prot, 0); };
  const calc = () => {
    const type = q('[name=type]').value; const imm = COUPS[type][2]; const immune = !!imm && !!powBest(c, imm); const why = [];
    q('#hit-nat').hidden = !immune; const nat = immune && q('[name=nat]').checked;
    let d = Math.max(0, (+q('[name=dmg]').value || 0) - (+q('[name=prot]').value || 0));
    if (nat) { d = 0; why.push(`${imm} : aucun effet`); }
    else if (immune) { why.push(`${imm} : ${d} divisé par deux`); d = half(d); }
    let i = nat ? -1 : GRAV.findLastIndex((g) => d >= a[g.toLowerCase()]); const fin = [];
    if (i >= 1) {
      const l = Object.entries(COUPE).filter(([n, [t]]) => t.includes(type) && powActif(c, n));
      for (const [n, [, cran]] of l) { fin.push(n); if (cran) i -= 1; why.push(`${n} : ${cran ? 'blessure réduite d’un cran, puis le pouvoir' : 'le pouvoir'} cesse 1d6 secondes`); }
    }
    const g = GRAV[i] || null; const champ = i >= 1 && sel().some((f) => f.n === 'Champ de force');
    q('#hit-res').textContent = g ? R.BLESSURES[g].n : 'Pas de blessure';
    q('#hit-why').innerHTML = why.map(esc).join('<br>');
    q('#hit-champ').hidden = !champ; q('#hit-ok').textContent = champ ? 'Appliquer sans test' : 'Appliquer'; q('#hit-ok').classList.toggle('pri', !champ);
    return { g, d, fin, note: q('[name=note]').value };
  };
  const setType = () => { const re = COUPS[q('[name=type]').value][1]; dlg.querySelectorAll('[data-fxp]').forEach((x) => { x.checked = re.test(pfx[+x.dataset.fxp].vs); }); setProt(); calc(); };
  dlg.querySelectorAll('input').forEach((x) => { x.oninput = calc; });
  dlg.querySelectorAll('[data-fxp]').forEach((x) => { x.onchange = () => { setProt(); calc(); }; });
  q('[name=type]').onchange = setType; setType();
  const subir = (h) => { finFx(c, h.fin); if (h.g) addWound(h.g, h.note); else commit(false); };
  q('#hit-ok').onclick = () => { const h = calc(); subir(h); closeDlg(); render(); if (h.g) reagir(h.g, h.d); };
  q('#hit-champ').onclick = () => {
    const h = calc(); const p = powBest(c, 'Champ de force'); closeDlg();
    const n = R.lvlInt(p.r); const delai = n >= 10 ? 'Tu peux le réactiver aussitôt.' : `Tu pourras le réactiver dans ${n >= 5 ? 'dix secondes' : 'une minute'}.`;
    openRoll({ label: 'Champ de force', r: p.r, unique: true, hint: `Réussi : le champ absorbe le coup et se détruit. Raté : ${R.BLESSURES[h.g].n.toLowerCase()}.`, fx: bonFx(c),
      done: (res) => { if (res.ok) { finFx(c, ['Champ de force']); commit(); } else { subir(h); render(); } },
      after: () => `Le champ absorbe le coup et se détruit : aucune blessure. ${delai}`,
      rate: `${R.BLESSURES[h.g].n} subie`, next: () => { closeDlg(); reagir(h.g, h.d); }, nextRate: reactions(c, h.g, h.d).length ? 'Réagir à la blessure' : '' });
  };
}
// Pouvoirs utilisables juste après avoir subi une blessure. dmg : dommages subis, protections déduites (absent si la blessure est notée à la main)
const PP_BLESSURE = { BL: 1, BG: 2, BF: 4, MS: 8 };
function reactions(c, g, dmg) {
  if (R.typeOf(c).nopp) return []; const l = []; const conv = powBest(c, 'Conversion physique'); const veng = powBest(c, 'Vengeance toxique'); const reb = powBest(c, 'Rebond');
  if (conv) l.push({ k: 'conv', n: 'Conversion physique', txt: `Regagner ${PP_BLESSURE[g]} PP, test ${R.GUERISON[g][0].toLowerCase()}`, b: [['1', '1 PP'], ['0', 'Sans PP, −4 col.']], note: 'sans PP : une fois par heure de jeu' });
  if (reb && dmg != null && powActif(c, 'Rebond')) l.push({ k: 'reb', n: 'Rebond', txt: `Renvoyer le coup : l’agresseur subit un niveau de dommage de ${dmg}`, b: [['2', '2 PP']], note: 'jusqu’à portée moyenne' });
  if (veng && g !== 'MS') l.push({ k: 'veng', n: 'Vengeance toxique', txt: `Arroser quelqu’un de ton sang, puissance +${{ BL: 2, BG: 4, BF: 6 }[g]}`, b: [['1', '1 PP']], note: 'portée très courte' });
  return l;
}
function reagir(g, dmg) {
  const c = C(); const l = reactions(c, g, dmg); if (!l.length) return;
  dialog(`${R.BLESSURES[g].n} : réagir ?`, l.map((x) => `<div class="trow"><div class="tn"><b>${x.n}</b><br><small>${esc(x.txt)} · <span class="muted">${esc(x.note)}</span></small></div><div class="row">${x.b.map(([v, t], i) => `<button class="btn sm ${i ? '' : 'pri'}" data-re="${x.k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join(''),
    '<button class="btn" data-dact="close">Fermer</button>');
  dlg.querySelectorAll('[data-re]').forEach((b) => { b.onclick = () => {
    const k = b.dataset.re; const pp = +b.dataset.v; const p = powBest(c, { conv: 'Conversion physique', reb: 'Rebond', veng: 'Vengeance toxique' }[k]);
    if (pp && !RW.payPP(c, pp, p.tal)) return toast(`Il faut ${pp} PP`);
    commit();
    if (k === 'reb') { b.disabled = true; b.textContent = 'Renvoyé'; return toast(`Rebond : –2 PP, niveau de dommage ${dmg} pour l’agresseur`); }
    closeDlg();
    if (k === 'veng') return attackRoll(c, { ...powWeapon(p), variable: false, puis: { BL: 2, BG: 4, BF: 6 }[g] });
    psiAvant(c, p.n, () => {
      openRoll({ label: p.n, r: p.r, unique: true, fx: [...(pp ? [] : [{ n: 'Sans dépenser de PP', v: -4, txt: '−4 colonnes' }]), ...bonFx(c)],
        done: (res) => { if (res.ok) { c.ppCur = (c.ppCur ?? R.ppMax(c)) + PP_BLESSURE[g]; commit(); } },
        after: () => `<b>+${PP_BLESSURE[g]} PP</b> (tu en as ${c.ppCur}).${c.ppCur > R.ppMax(c) ? ' Au-delà de ton maximum, retire 1 PP toutes les dix minutes.' : ''}` });
      rollState.diff = { BL: 'facile', BG: 'difficile', BF: 'tres', MS: 'incroyable' }[g]; showRoll();
    });
  }; });
}
// ---- Attaques mentales et spirituelles : effet selon la MR finale (règles p. 54 à 83 et suppléments) ----
const pl = (n, u) => `${n} ${u}${n > 1 && !/s$/.test(u) ? 's' : ''}`;
const palier = (m, ...t) => t[m >= 10 ? 3 : m >= 7 ? 2 : m >= 4 ? 1 : 0]; // MR 0-3, 4-6, 7-9, 10 et plus
const absorbe = (res, quoi, plus = '') => ({ res, gain: (m) => half(m), si: 'La victime en est réduite à 0 au pire : baisse le nombre si elle avait moins de rangs.',
  f: (m) => `Tu absorbes <b>${pl(half(m), 'rang')}</b> ${quoi}. Ils reviennent au rythme d’un toutes les dix minutes.${plus && ' ' + plus}` });
const eclat = (camp) => (m, x) => `Humain : hébété ${pl(x.d(), 'seconde')}. ${camp} : ${m < 4 ? 'blessure légère et un tour perdu' : `blessure fatale et hébété ${pl(x.d(), 'tour')} (pas d’attaque physique ni mentale, −4 en Défense)`}.`;
// res : ce qui résiste, si ce n'est pas dans les qualités ; mod : colonnes de la cible ; f(MR finale, { n : niveau, d(nb) : dés déjà lancés }) ;
// rate : conséquence d'un échec ; multi : un test par cible ; gain : PP regagnés ; seul : test sans résistance
const MENTAL = {
  'Absorption d\'amour': absorbe('l’intensité de son amour (niveau 2 en moyenne)', 'de ses sentiments amoureux'),
  'Absorption d\'énergie sexuelle': absorbe('l’intensité de son plaisir (niveau 2 en moyenne)', 'de plaisir', 'La victime s’endort une heure par rang.'),
  'Absorption de douleur': absorbe('Volonté', 'de douleur', 'Au plus 2 rangs pour une BL, 4 pour une BG, 8 pour une BF, 12 pour une MS.'),
  'Absorption de force': absorbe('Force', 'de Force', 'Ses seuils de blessure ne changent pas.'),
  'Absorption de gentillesse': absorbe('Chance', 'de Chance', 'Sans effet sur qui possède la Foi.'),
  'Absorption de présence': absorbe('Volonté', 'de Présence'),
  'Absorption de violence': absorbe('Force', 'de Force', 'Ses seuils de blessure ne changent pas.'),
  'Absorption de volonté': absorbe('Volonté', 'de Volonté'),
  'Absorption du bien': absorbe('Volonté', 'de Volonté'),
  'Absorption du mal': absorbe('Volonté', 'de Volonté'),
  'Accoutumance': { mod: '+4 si elle n’a jamais goûté la substance', f: (m) => `Accro : il lui faut sa dose ${palier(m, 'une fois par semaine', 'une fois par jour', 'quatre fois par jour', 'en permanence')}. En manque : Volonté divisée par deux, −4 colonnes à ses actions physiques et mentales.` },
  'Alliance': { multi: 'Un test pour chacune des deux personnes, les deux doivent réussir.', mod: 'chef d’une armée en guerre +3, victime de Discorde +2, conflit récent −1, conflit ancien −2', f: () => 'Elle est prête à se réconcilier. Si l’autre cède aussi, ils trouvent un terrain d’entente ou deviennent amis.' },
  'Assaut spirituel': { f: (m) => `La victime perd <b>${m} PP</b> (ou ce qui lui reste) et <b>${half(m)} PF</b> (la moitié des PP vraiment perdus). Sans effet sur qui n’a pas de PP.` },
  'Baiser vampirique': { gain: (m) => m, f: (m) => `Blessure légère à la victime, en plus de la morsure, et tu regagnes <b>${m} PP</b>. Même victime le même jour : un cran de gravité de plus à chaque fois.` },
  'Camisole': { f: (m, x) => `Maladie mentale de ton choix, ${palier(m, `pendant ${pl(x.d(), 'minute')}`, `pendant ${pl(x.d(), 'heure')}`, `pendant ${pl(x.d(), 'jour')}`, 'permanente')}.` },
  'Cauchemar': { f: (m) => `Réveil en sueur, impossible de se rendormir avant ${pl(m, 'heure')}. −2 colonnes à toutes ses actions physiques et mentales la journée suivante.` },
  'Cauchemar mortel': { f: (m, x) => `La victime se réveille blessée : niveau de dommage <b>${m + x.n}</b> (MR ${m} + niveau ${x.n}).` },
  'Chant angélique': { multi: 'Un test pour chaque démon de la zone.', f: (m) => `Ce démon subit <b>−${m} colonnes</b> à toutes ses actions, Défense comprise, tant que tu chantes.` },
  'Hurlement démoniaque': { multi: 'Un test pour chaque ange de la zone.', f: (m) => `Cet ange subit <b>−${m} colonnes</b> à toutes ses actions, Défense comprise, tant que tu hurles.` },
  'Charme': { f: (m, x) => `Charmée ${palier(m, `pendant ${pl(x.d(), 'minute')}`, `pendant ${pl(x.d(), 'heure')}`, `pendant ${pl(x.d(), 'jour')}`, 'de façon permanente')}. Tu as +10 colonnes en Baratin, Discussion et Séduction contre elle, et elle ne t’attaque plus.` },
  'Contrôle des animaux': { seul: 'Difficulté selon l’animal : poissons et insectes Facile, reptiles et oiseaux Difficile, essaims et mammifères Très difficile, primates et dauphins Incroyable.', f: () => 'L’animal obéit à tes ordres mentaux, sans aller contre ses instincts.' },
  'Corruption': { f: () => 'La victime oublie toute morale quand il s’agit d’argent : tout s’achète, à un prix fixé par le MJ.' },
  'Décrépitude': { f: (m) => `Vieillard repoussant : Force et Présence divisées par deux, pendant ${pl(m, 'jour')} (${pl(m, 'heure')} pour un ange ou un démon).` },
  'Discorde': { multi: 'Un test pour chacune des deux personnes, les deux doivent réussir.', f: (m) => `Si l’autre cède aussi : ${palier(m, `séparation pendant ${pl(m, 'jour')}`, `dispute pendant ${pl(m, 'heure')}`, `pugilat au corps à corps pendant ${pl(m, 'minute')}`, `combat, toutes armes, pendant ${pl(m, 'seconde')}`)}.` },
  'Domination': { f: (m) => `Ton esprit contrôle son corps pendant <b>${pl(m, 'minute')}</b>. Tu as ses pouvoirs physiques et mentaux, et tes propres pouvoirs spirituels. Ton corps est sans défense.` },
  'Enfance': { f: (m, x) => `La victime se comporte comme un enfant de ${x.d(2)} ans, pendant ${pl(m, 'heure')}.` },
  'Exorcisme': { f: () => 'Le démon retourne en enfer : il est éliminé.', rate: (x) => `Tu es assommé pendant ${pl(x.d(), 'minute')}` },
  'Gag absurde': { multi: 'Un test par cible, 3 PP par cible.', f: (m) => `Monde loufoque pendant ${pl(m, 'seconde')} : −4 colonnes pour attaquer et esquiver, et un test de Volonté opposé au niveau du pouvoir pour se concentrer.` },
  'Glandage': { multi: 'Un test par cible. Tu subis toi-même l’effet, sans résister.', f: (m) => `Pendant ${pl(m, 'minute')}, la victime perd 1 PF par seconde d’activité. À 0 PF, elle s’endort jusqu’à la fin de l’effet.` },
  'Illusions': { f: (m) => `Illusion : ${palier(m, 'vague impression', 'vue et ouïe imprécises', 'vue, ouïe et odorat précis', 'quasi réelle, même au contact')}. Aucune blessure réelle.` },
  'Lire les pensées': { f: (m) => (m < 4 ? 'Tu lis ses pensées superficielles du moment.' : 'Tu lis des pensées plus enfouies : projets de la journée, avis, sentiments. Pas ses secrets.') },
  'Lumière céleste': { f: eclat('Démon') },
  'Ténèbres sataniques': { f: eclat('Ange') },
  'Nécrose': { f: (m) => `Sa blessure grave (ou pire) reste ouverte pendant ${pl(m, 'jour')}, sans guérison possible en dépensant des PP.` },
  'Orgasme mortel': { f: () => 'Mort subite, ou esclave charmé de façon permanente, à ton choix.' },
  'Paralysie': { f: (m, x) => (m < 4 ? `Ralentie : elle passe un tour sur deux pendant ${pl(x.d(), 'seconde')}.` : `Paralysée pendant <b>${pl(x.d(), 'seconde')}</b> : aucune action physique, mais elle peut agir mentalement ou spirituellement.`) },
  'Pari stupide': { mod: '+6 si le défi est ouvertement suicidaire', f: (m) => `La victime tente de relever le défi, ${m} fois au plus. Si elle gagne, elle est immunisée dix ans.` },
  'Perturbation de pouvoir': { f: (m) => { const k = Math.min(m, 5); return `La victime reçoit <b>${k} PP</b> (au plus ce que tu as dépensé, 5 ici) et ne peut plus dépenser de PP pendant ${pl(k, 'seconde')}. Chacun de ses pouvoirs constants a une chance sur deux de s’interrompre.`; } },
  'Pétrification': { f: (m) => (m < 4 ? `Une partie du corps, souvent un bras, est changée en pierre pendant au moins ${m * 10} minutes.` : m < 10 ? `Entièrement changée en pierre pendant au moins <b>${m * 10} minutes</b>, puis un test standard de Force pour se libérer.` : 'Entièrement changée en pierre, de façon permanente.') },
  'Peur': { mod: '+4 pour une créature surnaturelle', f: (m, x) => (m < 4 ? 'Elle hésite et passe un tour.' : `Paniquée pendant <b>${pl(x.d(), 'minute')}</b>. ${x.de < 3 ? 'Tétanie : recroquevillée, −8 colonnes si elle doit agir' : x.de < 6 ? 'Fuite : elle s’enfuit le plus loin possible' : 'Rage : elle attaque la source de sa peur, −2 colonnes à toutes ses actions, Défense comprise'} (dé de réaction : ${x.de}).`) },
  'Philosophie': { f: () => 'La victime est persuadée que tu as raison et adopte ton point de vue, sans changer de nature profonde.' },
  'Pollen': { mod: '+4 pour un démon ou un prince-démon', f: (m) => `Elle cesse de combattre et gambade pendant ${pl(m, 'minute')}, ou jusqu’à ce qu’on l’attaque.` },
  'Possession': { seul: 'Test standard, sur un humain volontaire.', f: () => 'La victime devient un démon mineur. Tu perds définitivement 1 PP : note-le sur ta fiche.' },
  'Projection temporelle': { f: (m, x) => `Envoyée dans le futur : ${palier(m, `${x.d(2)} secondes`, `${x.d(2)} minutes`, `${x.d(2)} jours`, `${x.d(2) * 100} ans`)}.` },
  'Résurrection macabre': { mod: '−2', f: (m) => `Le mort devient un zombie amical pendant ${pl(m, 'jour')}. Agilité, Présence et Chance/Foi à 1.` },
  'Rêve': { f: (m) => `Tu remplaces ${pl(Math.max(1, half(m)), 'souvenir')}, vieux de ${pl(m, 'jour')} au plus.` },
  'Rêve divin': { f: (m) => `Tu lis sa mémoire et modifies ${pl(m, 'souvenir')}, vieux de ${pl(m, 'an')} au plus.` },
  'Sommeil': { f: (m, x) => `La victime perd <b>${m} PF</b>. Si elle tombe ainsi à 0, elle s’endort pendant ${pl(x.d(), 'minute')}.` },
  'Suicide': { f: (m, x) => `La victime obéira à l’ordre dans ${pl(x.d(), 'jour')}. Au dernier moment, un test de Volonté très difficile peut la sauver. Humains seulement.` },
  'Torture': { f: (m) => `Elle répond sans rien cacher à <b>${pl(m, 'question')}</b> de 15 secondes au plus.`, rate: (x) => (x.n >= 5 ? 'Aucun effet, blessure légère seulement si tu le veux' : 'La victime subit une blessure légère, sans autre effet') },
  'Vie subaquatique': { f: (m) => `Branchies pendant ${pl(m, 'minute')}. À l’air libre, un humain ne peut presque plus agir ; un ange ou un démon a −4 colonnes à toutes ses actions.` },
  'Voix impérieuse': { multi: 'Un test pour chaque personne qui entend.', f: (m) => `Elle suit l’ordre pendant ${pl(m, 'seconde')}, sauf s’il est suicidaire ou contraire à sa nature.` },
  'Conscience': { f: () => 'Libérée de tout contrôle mental ou spirituel (Charme, Domination…), de ses complexes et de ses illusions sur elle-même.' },
  'Embrasement': { f: () => 'Elle s’enflamme de la tête aux pieds, et rien ne peut étouffer ces flammes.' },
  'Tolérance': { f: (m) => `Elle oublie son intégrisme pendant ${pl(m, 'heure')} : +4 colonnes pour qui tente de l’influencer.` },
  'Fantasme': { f: () => 'La cible succombe au fantasme placé.' },
  'Révolte': { f: () => 'Elle décide de se libérer aussitôt de ce qui l’opprime, souvent violemment.' },
  'Barbarie': { f: (m) => `Folie primitive pendant ${pl(m, 'minute')} : Foi divisée par deux (pas la Chance), comportement totalement inconsidéré.` },
  'Siphon onirique': { f: () => 'Elle s’endort sur-le-champ, et son esprit est aspiré dans la bulle.' },
  'Allergie': { multi: 'Test modifié selon la rareté de la substance : de Légendaire (omniprésente) à Facile (très rare).', f: (m) => (m < 4 ? 'Simples éternuements et yeux rouges.' : `−2 colonnes à ses actions physiques et mentales tant qu’elle est exposée.${m >= 10 ? ' Toucher la substance lui inflige une blessure fatale.' : ''}`) },
  'Aphasie': { f: (m) => `Elle ne peut plus communiquer, ni par la parole, ni par écrit, ni par gestes, pendant ${pl(m, 'heure')}.` },
  'Avidité': { f: () => 'Elle éprouve un besoin pressant de posséder le bien que tu as choisi.' },
  'Bénévolat': { f: () => 'Elle t’aide pour cette tâche précise : son temps et ses efforts, pas son argent.' },
  'Coup de foudre': { multi: 'Le MJ peut donner des malus selon la situation.', f: (m) => `Elle tombe amoureuse de la personne choisie. Intensité : ${m}.` },
  'Croque-mitaine': { f: (m) => `Un monstre visible d’elle seule la poursuit pendant ${pl(m, 'round')}.` },
  'Démonologie': { f: (m) => `Tu apprends le nom de ${pl(m, 'pouvoir')}, du plus haut niveau au plus bas.` },
  'Dépression': { f: (m) => `Tristesse profonde pendant ${pl(m, 'jour')}.` },
  'Détection des desseins': { f: () => 'Tu perçois, en termes vagues, ce qui la motive profondément.' },
  'Discours spécieux': { f: (m, x) => `Elle admet tes arguments, même absurdes, et s’en rend compte dans ${pl(x.d(), 'minute')}.` },
  'Échange spirituel': { f: () => 'Vos esprits échangent leurs corps, définitivement.' },
  'Effets secondaires': { f: (m) => `Chaque soin se retourne contre elle pendant une semaine, jusqu’à ${pl(m, 'point')} perdus au total.` },
  'Euphorie': { f: (m) => `Euphorique pendant ${pl(m, 'heure')}.` },
  'Hypocrisie': { f: (m) => `Extrêmement polie et serviable envers toi pendant ${pl(m, 'heure')}.` },
  'Ironie': { f: (m, x) => `Elle abandonne tout pour t’attaquer. Si elle ne le peut pas : −4 colonnes à toutes ses actions pendant ${pl(x.n, 'minute')}.` },
  'Marchandage': { multi: 'Fort malus pour toi si l’échange est trop défavorable à la cible.', f: () => 'Elle accepte les termes de l’échange.' },
  'Martyre': { f: () => 'Elle est prête à tout pour ses convictions, jusqu’à tuer ou mourir.' },
  'Morlock': { f: (m, x) => `L’humain devient une créature défigurée : Présence divisée par deux, Force +${pl(x.n, 'rang')}, ongles d’acier et Apparence horrifique 2.` },
  'Rage': { f: (m) => `L’animal redevient sauvage pendant ${pl(m, 'heure')}.` },
  'Respect': { f: (m) => `Elle respecte les femmes pendant ${pl(m, 'heure')} ; si elle en attaque une malgré tout, −${m} colonnes.` },
  'Sermon': { f: () => 'Elle te confesse ses pires péchés, avec d’autant plus de détails que la MR est élevée.' },
};
const quals = (n) => { const d = R.powerDef(n) || {}; return d.q || R.powerDef(d.parent)?.q || ''; };
const estMental = (p) => !!p.r && p.n !== 'Parasite intellectuel' && /attaque (mentale|spirituelle)/.test(quals(p.n)) && !powWeapon(p);
// gratuit : lancé sans dépenser de PP (Absorptions et Baiser vampirique : une fois par heure, la victime a +4 colonnes)
function mentalRoll(c, p, { label, char, gratuit } = {}) {
  const e = MENTAL[p.n] || {}; const q = quals(p.n); const n = R.lvlInt(p.r); const d = R.powerDef(p.n) || {};
  const par = e.res || q.match(/Chance\/Foi|Volonté|Force|Foi/)?.[0] || 'Volonté';
  const mod = [/Volonté -2/.test(q) ? '−2' : '', e.mod].filter(Boolean).join(', ');
  const libre = gratuit && e.gain ? ' Sans dépenser de PP (une fois par heure de jeu) : elle a +4 colonnes.' : '';
  const x = () => { const l = rollState.des ||= Array.from({ length: 3 }, R.d6); return { n, de: l[2], d: (k = 1) => l.slice(0, k).reduce((t, v) => t + v, 0) }; };
  const defaut = () => esc(d.s || 'Le pouvoir fait effet : voir sa description.');
  const ment = /attaque mentale/.test(q);
  openRoll({ label: label || p.n, r: p.r, char, unique: !!e.gain && !char, kind: e.seul ? 'test' : 'resiste',
    hint: e.seul || `${e.res?.startsWith('l’') ? `Résisté par ${e.res}` : `Résisté par la ${par} de la cible`}${mod ? ` (ses colonnes : ${mod})` : ''}.${libre}${e.multi ? ' ' + e.multi : ''}`,
    fx: char ? [] : [...crucifixFx(c, d), ...bonFx(c)], rate: () => (e.rate ? e.rate(x()) : ''),
    after: (res) => {
      const s = rollState; if (e.seul) return e.f(res.mr, x());
      const vic = s.vic || 0; const m = (s.prot2 ? half(res.mr) : res.mr) - vic;
      const k = e.gain && m >= 0 ? Math.min(e.gain(m), s.gain ?? Infinity) : 0;
      return `<div class="rt-row"><span>MR de la cible <small class="muted">0 si elle rate</small></span><span class="stepper"><button data-ract="vic" data-v="-1">–</button><b>${vic}</b><button data-ract="vic" data-v="1">+</button></span></div>
        <div class="rt-chips"><button class="${s.prot2 ? 'on' : ''}" data-ract="prot2" aria-pressed="${!!s.prot2}">Cible sous Protection de l’${ment ? 'esprit' : 'âme'} <b>MR ÷ 2</b></button></div>
        ${m < 0 ? `<b>La cible résiste</b> : ${esc(e.rate ? e.rate(x()) : 'aucun effet')}.` : `<b>MR finale ${m}</b><br>${e.f ? e.f(m, x()) : defaut()}`}
        ${m >= 0 && e.gain && !char ? gainHtml(s, k, e.gain(m), e.si) : ''}`;
    } });
}
// PP regagnés : nombre ajustable, versé une seule fois
function gainHtml(s, k, max, note = '') {
  s.gainNow = k; s.gainMax = max;
  return s.pris != null ? `<div class="small" style="margin-top:6px"><b>+${s.pris} PP</b> (tu en as ${C().ppCur}).${C().ppCur > R.ppMax(C()) ? ' Au-delà de ton maximum, retire 1 PP toutes les dix minutes.' : ''}</div>`
    : `<div class="rt-row"><span>PP regagnés</span><span class="stepper"><button data-ract="gain" data-v="-1">–</button><b>${k}</b><button data-ract="gain" data-v="1">+</button></span></div>${note ? `<div class="small muted">${note}</div>` : ''}<button class="btn pri" style="margin-top:8px" data-ract="prendre" ${k ? '' : 'disabled'}>Ajouter ${k} PP</button>`;
}
// ---- Soins ----
const DIFF_BL = { BL: 'facile', BG: 'difficile', BF: 'tres', MS: 'incroyable' };
// Guérison : on choisit la gravité avant de payer. Le pouvoir ne marche pas sur soi
function guerisonDialog(c, p, cost) {
  chooseList('Guérison : quelle blessure soigner ?', Object.entries(R.BLESSURES).map(([g, w]) => ({ g, label: w.n, sub: `Test ${R.GUERISON[g][0].toLowerCase()} · rend ${w.pf} PF${g === 'MS' ? ` · dans les ${pl(R.lvlInt(p.r), 'seconde')}` : ''}` })), (it) => setTimeout(() => {
    if (cost && !RW.payPP(c, cost, p.tal)) return toast('Pas assez de PP');
    if (cost) { commit(); toast(`${p.n} : –${cost} PP (reste ${c.ppCur})`); }
    psiAvant(c, p.n, () => { openRoll({ label: `Guérison : ${R.BLESSURES[it.g].n.toLowerCase()}`, r: p.r, unique: true, fx: bonFx(c), hint: 'Sur quelqu’un d’autre, en le touchant.',
      after: () => `Blessure guérie : la cible regagne <b>${R.BLESSURES[it.g].pf} PF</b>. Sur sa fiche : Combat, « Guérison reçue ».` }); rollState.diff = DIFF_BL[it.g]; showRoll(); });
  }), { search: false });
}
// Blessure guérie par le pouvoir de quelqu'un : elle disparaît et rend ses PF
function soinRecu(c) {
  chooseList('Guérison reçue : quelle blessure ?', c.blessures.map((b) => ({ b, label: R.BLESSURES[b.g].n + (b.note ? ` (${b.note})` : ''), sub: `rend ${R.BLESSURES[b.g].pf} PF` })), (it) => {
    c.blessures = c.blessures.filter((b) => b !== it.b); c.pfCur = Math.min(R.annexes(c).pf, (c.pfCur ?? 0) + R.BLESSURES[it.b.g].pf);
    toast(`Blessure guérie : +${R.BLESSURES[it.b.g].pf} PF`); commit();
  }, { search: false });
}
// Régénération : chaque heure, un test par blessure la réduit d'un cran
function regenRoll(c, b) {
  const p = powBest(c, 'Régénération'); if (!p || !DIFF_BL[b.g] || b.g === 'MS') return; const g = b.g;
  const apres = GRAV[GRAV.indexOf(g) - 1];
  openRoll({ label: `Régénération : ${R.BLESSURES[g].n.toLowerCase()}`, r: p.r, unique: true, hint: 'Un test par blessure et par heure de jeu.', fx: bonFx(c),
    done: (res) => { if (!res.ok) return; if (apres) b.g = apres; else c.blessures = c.blessures.filter((x) => x !== b); commit(); },
    after: () => (apres ? `La blessure devient une ${R.BLESSURES[apres].n.toLowerCase()}.` : 'La blessure disparaît.'), rate: 'Nouvel essai dans une heure' });
  rollState.diff = DIFF_BL[g]; showRoll();
}
// Conversion mentale : après une attaque mentale subie, regagner les PP dépensés par l'attaquant
function convMentale(c, p, gratuit) {
  openRoll({ label: p.n, r: p.r, unique: true, hint: `Après avoir subi une attaque mentale.${gratuit ? ' Sans dépenser de PP : une fois par heure de jeu.' : ''}`,
    fx: [...(gratuit ? [{ n: 'Sans dépenser de PP', v: -4, txt: '−4 colonnes' }] : []), ...bonFx(c)],
    after: () => gainHtml(rollState, rollState.gain ?? 1, 30, 'Mets le nombre de PP dépensés par ton attaquant.') });
  rollState.diff = 'tres'; showRoll();
}
// Psi : le test du talent psionique précède l'usage du pouvoir
const psiTal = (c, n) => (c.type === 'psi' ? Object.entries(R.PSI_POUVOIRS).find(([, l]) => l.includes(n))?.[0] : null);
function psiAvant(c, n, suite, parent) {
  const t = psiTal(c, n); if (!t) return suite();
  return openRoll({ label: `${t} (activation de ${n})`, r: talJ(c, t), unique: true, parent, after: () => 'Le pouvoir s’active.', next: suite, nextOk: `Continuer : ${n}` });
}
// Pouvoirs utilisables juste après une attaque réussie (règles p. 53 à 82)
const SUITES = {
  'Maîtrise martiale': { ok: () => true, si: 'blessure +1 cran', res: () => 'La blessure infligée monte d’un cran (une BL devient une BG…).', ms: true },
  'Frappe ultime': { ok: (w) => w.melee, si: 'ignore l’armure', hint: 'Difficile ; Très difficile face à une armure hyperdense comme un Champ de force.', res: () => 'L’armure de l’adversaire est ignorée : ne retire pas sa protection.' },
  'Éventration': { ok: (w) => w.talent === 'Corps à corps' && !w.pow, si: 'dommages augmentés', force: true, res: (r, d) => `Dommages : <b>${d + r.mr}</b> (${d} + MR ${r.mr}), moins la MR de Force de la victime.`, rate: 'dommages inchangés, mais l’attaque n’est plus non-létale' },
  'Poison': { ok: (w) => w.talent === 'Corps à corps', si: 'si BL ou plus', force: true, res: (r) => `Une blessure grave en plus, sauf si la victime résiste avec une MR de ${r.mr} ou plus.` },
  'Maladie': { ok: (w) => w.talent === 'Corps à corps', si: 'si BL ou plus', force: true, res: (r) => `Maladie mortelle, sauf si la victime résiste. MR finale (${r.mr} moins sa MR) de 4 ou plus : 1d6 jours à vivre ; sinon 1d6 semaines.` },
  'Douleur': { ok: (w) => w.melee, si: '−4 à ses actions', force: true, hint: ' Elle a +4 colonnes si c’est un ange ou un démon, +8 si c’est un avatar.', res: (r) => `−4 colonnes à toutes les actions de la victime pendant ${r.mr} secondes, moins sa MR de Force.` },
};
function suitesHtml(c, w, dmg) {
  const s = rollState; if (!s || R.typeOf(c).nopp) return '';
  const l = Object.entries(SUITES).filter(([n, x]) => x.ok(w) && powBest(c, n)); if (!l.length) return '';
  s.dmg = dmg; s.bilan ||= {};
  return `<div class="rt-lab">Après le coup</div><div class="rt-chips">${l.map(([n, x]) => `<button data-ract="suite" data-v="${esc(n)}" ${n in s.bilan ? 'disabled' : ''}>${esc(n)} <b>${powCost(n)} PP</b> <small>${esc(x.si)}</small></button>`).join('')}</div>${Object.entries(s.bilan).filter(([, t]) => t).map(([n, t]) => `<div class="small"><b>${esc(n)}</b> : ${t}</div>`).join('')}`;
}
function suiteRoll(parent, n) {
  const c = C(); const x = SUITES[n]; const p = powBest(c, n); const pp = powCost(n); if (n in parent.bilan) return;
  if (!RW.payPP(c, pp, p.tal)) return toast(`Il faut ${pp} PP pour ${n}`);
  parent.bilan[n] = 'raté, PP dépensés'; commit(); toast(`${n} : –${pp} PP (reste ${c.ppCur})`);
  const d = parent.dmg; const txt = (r) => x.res(r, d) + (x.ms ? ` Si c’était déjà une mort subite, la victime a −${half(r.mr)} colonne(s) à son test de Force pour survivre.` : '');
  psiAvant(c, n, () => openRoll({ label: n, r: p.r, unique: true, parent, kind: x.force ? 'resiste' : 'test', fx: [...crucifixFx(c, R.powerDef(n)), ...bonFx(c)],
    hint: x.force ? `Test résisté : la victime fait ensuite un test de Force, à comparer à ta MR.${x.hint || ''}` : x.hint || '',
    done: (r) => { parent.bilan[n] = r.ok ? txt(r) : x.rate || 'raté, aucun effet'; }, after: txt, rate: x.rate || 'Aucun effet, les PP sont dépensés' }), parent);
}
function addWound(g, note = '') {
  const c = C();
  c.blessures.push({ g, ouverte: true, note });
  c.pfCur = (c.pfCur ?? R.annexes(c).pf) - R.BLESSURES[g].pf;
  commit(false);
  if (g === 'MS') toast(R.typeOf(c).camp === 'neutre' && R.usesChance(c) && !powBest(c, 'Régénération') ? 'Mort subite : le personnage meurt…' : 'Mort subite : test standard de Force pour survivre !');
  else toast(`${R.BLESSURES[g].n} : –${R.BLESSURES[g].pf} PF`);
}

// ================= Générateur de personnage =================
let gen = null;
const GTYPES = [
  ['', ['ange', 'demon']], // cartes Ange et Démon, sans titre
  ['Autres personnages (livre de base, chap. 5)', ['humain', 'heroique', 'serviteur', 'soldat', 'fils', 'mortvivant', 'familier', 'incube', 'combat']],
  [`${campIco('tiers')} Troisième Force (Les Petites Apocalypses)`, ['psi', 'paien', 'renegat_a', 'renegat_d', 'fee', 'monstre']],
];
const TYPE_DESC = {
  ange: 'Serviteur d\'un archange, incarné dans un corps humain. 100 PA.', demon: 'Serviteur d\'un prince-démon, incarné dans un corps humain. 80 PA.',
  humain: 'Humain ordinaire, sans pouvoir. 20 PA.', heroique: 'Humain compétent et aguerri. 40 PA.', serviteur: 'Humain au service des forces du bien. 32 PA.',
  soldat: 'Humain intégriste qui sert de troupe aux anges. 40 PA.', fils: 'Enfant d\'un ange et d\'une humaine, élite des soldats de Dieu. 100 PA.',
  mortvivant: 'Cadavre animé par une âme arrachée aux enfers. 25 PA.', familier: 'Esprit démoniaque incarné dans un animal ou un objet. 40 PA.',
  incube: 'Enfant d\'un démon et d\'un(e) humain(e). 80 PA.', combat: 'Démon façonné pour la guerre. 80 PA.',
  psi: 'Humain doté de pouvoirs psioniques, membre d\'une conpsi. 40 à 120 PA.', paien: 'Âme d\'un héros des anciens dieux réincarnée. 60 à 120 PA.',
  renegat_a: 'Ange qui a quitté sa hiérarchie. 100 à 120 PA.', renegat_d: 'Démon qui a quitté sa hiérarchie. 80 à 120 PA.',
  fee: 'Lutin, elfe, nymphe… réfugié de Faërie. 40 à 120 PA.', monstre: 'Fantôme, expérience ratée, créature mythologique. 60 à 120 PA.',
};
// Choix du supérieur : un tiroir par supérieur (toute sa fiche, lisible sans avoir de personnage) et un bouton « Choisir »
const SUP_AIDE = '<p class="small muted">Touche un nom pour ouvrir ou fermer sa fiche complète.</p>';
function supDrawer(s, act) {
  const h = SUP_HIER[s.n] || {};
  const pick = (label, cls) => `<button class="btn sm pri ${cls}" data-g="${act}" data-v="${esc(s.n)}" aria-label="Choisir ${esc(s.n)}">${label}</button>`;
  const line = (k, v) => (v ? `<p><b>${k}</b> : ${v}</p>` : '');
  const pows = (s.pw || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const d = R.powerDef(x.replace(/\s*\d+$/, '')); const sum = d?.s || (d?.parent && R.powerDef(d.parent)?.s);
    return sum ? `<li><b>${esc(x)}</b> : ${esc(sum)}</li>` : '';
  }).join('');
  return `<div class="sup-dr"><details><summary><b>${esc(s.n)}</b>${s.src === 'dudule' ? ' <span class="badge">Dudule</span>' : s.src === 'maison' ? ' <span class="badge">Maison</span>' : ''}
      <small>${esc(s.titre)}${s.prof ? ' · profil : ' + esc(s.prof) : ''}</small>${s.pw ? `<small>Pouvoirs : ${esc(s.pw)}</small>` : ''}</summary>
    <div class="sup-in">${s.desc ? `<p class="sup-txt">${esc(s.desc)}</p>` : ''}${supMaj(s)}
      <div class="sup-regles">${supFiche(s)}</div>
      ${s.avantage ? `<p>${esc(s.avantage)}</p>` : ''}${line('Talent exotique compté comme secondaire', esc((s.exo || []).join(', ')))}
      ${pows ? `<h4>Ses pouvoirs en bref</h4><ul>${pows}</ul>` : ''}
      ${h.grades || h.inv || h.com != null || h.intervention || h.blames ? '<h4>Hiérarchie</h4>' : ''}
      ${line('Titres de grade', (h.grades || []).map((x, i) => `${i + 1}. ${esc(x)}`).join(' · '))}
      ${line('Invocation', esc(h.inv || ''))}${line('Communication', h.com != null ? esc(String(h.com)) : '')}
      ${line('Quand on l\'invoque', esc(h.intervention || ''))}
      ${line('Blâmes (d6)', h.blames ? blameGroups(h.blames).map(([a, b, txt]) => `${a === b ? a : a + '-' + b}. ${esc(txt || '—')}`).join(' · ') : '')}
      ${pick('Choisir ' + esc(s.n), 'sup-end')}</div></details>${pick('Choisir', 'sup-pick')}</div>`;
}
// table : code d'une table de jeu à rejoindre une fois le personnage créé (« Nouveau personnage dans cette table »)
// infil : 'Mathias' ou 'Zanag' (lien secret du MJ) : le vrai camp et ce supérieur, plus une couverture à choisir
function startGenerator(tableId = null, infil = '') {
  const g = gen = { step: 'type', table: tableId, infil, crea: tableId ? table.crea(tableId) : null };
  if (infil) g.crea = { types: [INFILTRES[infil].vrai], sup: [infil], mot: missionTxt(infil) };
  drawGen();
  if (!tableId || infil) { if (infil) table.refreshCrea(tableId); return; }
  // Le MJ a pu changer ses règles depuis : on les relit sans faire attendre le joueur
  table.refreshCrea(tableId).then((crea) => {
    if (gen !== g || JSON.stringify(crea) === JSON.stringify(g.crea)) return;
    g.crea = crea; if (['type', 'method', 'profil', 'sup', 'supMesure'].includes(g.step)) drawGen();
  });
}
const missionTxt = (n) => (n === 'Mathias'
  ? 'Mission secrète : tu es un ange de Mathias, infiltré parmi les démons. Les autres joueurs te croiront démon.'
  : 'Mission secrète : tu es un démon de Zanag, infiltré parmi les anges. Les autres joueurs te croiront ange.');
// ---- Règles de création d'une table : { types, sup, mot }, null = tout est permis ----
const typeOk = (crea, k) => !crea?.types || crea.types.includes(k);
const supOk = (crea, n) => !crea?.sup || crea.sup.includes(n);
const supRapide = (s) => s.src === 'base' || (s.src === 'maison' && !!s.c); // a ses modificateurs de création rapide
const aSuperieur = (k) => R.TYPES[k].sup || R.TYPES[k].camp !== 'neutre';   // types à qui l'on demande un supérieur
// Ce qui, dans une fiche, sort des choix du MJ
function horsListe(x, crea) {
  const c = faux(x); const out = []; // un infiltré est jugé sur sa couverture : rien ne le trahit
  if (!typeOk(crea, c.type)) out.push(R.TYPES[c.type]?.n || c.type);
  if (c.superieur && !supOk(crea, c.superieur)) out.push(c.superieur);
  return out;
}
function drawGen() {
  const g = gen;
  let body = '', foot = '', title = 'Nouveau personnage';
  if (g.step === 'type') {
    // Ange et démon : deux grandes cartes illustrées ; les autres types en liste
    const DUO = { demon: 'img/demon.webp', ange: 'img/ange.webp' };
    const DUO_ICO = CAMP_ICO; // auréole et cornes au-dessus du titre
    const tb = g.table && table.list().find((x) => x.id === g.table);
    body = (tb ? `<div class="gen-table"><b>${esc(tb.name)}</b>${g.crea?.mot ? `<p>${esc(g.crea.mot)}</p>` : ''}</div>` : '')
      + GTYPES.map(([h, l]) => [h, l.filter((k) => typeOk(g.crea, k))]).filter(([, l]) => l.length).map(([h, list]) => (h ? `<div class="list-h">${h}</div>` : '') + (list.every((k) => DUO[k])
      ? `<div class="duo ${list.length === 1 ? 'solo' : ''}">${['ange', 'demon'].filter((k) => list.includes(k)).map((k) => `<button class="duo-card ${k}" data-g="type" data-v="${k}">
          <span class="dc-ico">${DUO_ICO[k]}</span><b>${R.TYPES[k].n}</b><small>${TYPE_DESC[k].replace(/\s*\d+ PA\.?\s*$/, '')}</small>
          <span class="dc-pa">${R.TYPES[k].pa} PA</span><span class="dc-img"><img src="${DUO[k]}" alt="${R.TYPES[k].n}"></span></button>`).join('')}</div>`
      : list.map((k) => `<button class="choice" data-g="type" data-v="${k}"><span><b>${R.TYPES[k].n}</b><small>${TYPE_DESC[k]}</small></span></button>`).join(''))).join('');
  } else if (g.step === 'tier') {
    const t = R.TYPES[g.type];
    title = t.n;
    body = `<p class="small muted">${esc(t.note || '')}</p>` + t.tiers.map((x, i) => `<button class="choice" data-g="tier" data-v="${i}"><span><b>${esc(x[0])} — ${x[1]} PA</b><small>Caracs ${x[2].join('–')} PA · Talents ${x[3].join('–')} PA · Pouvoirs ${x[4].join('–')} PA · ${x[5]} PP max</small></span></button>`).join('');
  } else if (g.step === 'method') {
    title = R.TYPES[g.type].n;
    const rapide = R.SUPERIEURS.some((s) => s.camp === g.camp && supRapide(s) && supOk(g.crea, s.n));
    body = (rapide ? '' : '<p class="small muted">Les supérieurs choisis par ton MJ n’existent qu’en création sur mesure.</p>') + (!rapide ? '' : `<button class="choice" data-g="method" data-v="rapide"><span><b>Création rapide</b><small>Un profil, un supérieur, deux pouvoirs tirés aux dés : le personnage est prêt en deux minutes. Conseillée pour débuter.</small></span></button>
      <button class="choice" data-g="method" data-v="inter"><span><b>Création intermédiaire</b><small>Création rapide, puis retouches en dépensant les mêmes PA (échanger un talent, choisir ses pouvoirs…).</small></span></button>`) + `
      <button class="choice" data-g="method" data-v="mesure"><span><b>Création sur mesure</b><small>${R.TYPES[g.type].pa} PA à répartir librement entre caractéristiques, talents, pouvoirs et PP.</small></span></button>`;
  } else if (g.step === 'profil') {
    title = 'Le profil';
    body = R.PROFILS.map((p, i) => p.v.map(([vn, camp], vi) => {
      if (camp !== 'both' && camp !== g.camp) return '';
      const car = R.CARACS.map((k, j) => (p.c[vi][j] ? k.ab + ' ' + sgn(p.c[vi][j]) : '')).filter(Boolean).join(', ');
      const tal = R.parseMods(p.tp, vi).map((m) => [m.t, Math.max(m.g || 0, m.s || 0)]).filter(([, v]) => v > 0).map(([t, v]) => t + ' ' + sgn(v)).join(', ');
      return `<button class="choice" data-g="profil" data-v="${i}" data-var="${vi}"><span><b>${vn}</b><span class="prof-txt">${esc(p.desc[vi])}</span><small>${esc(car)}<br>${esc(tal)}</small></span></button>`;
    }).join('')).join('');
  } else if (g.step === 'sup') {
    title = 'Le supérieur';
    const pname = R.PROFILS[g.profil].v[g.variant][0];
    const list = R.SUPERIEURS.filter((s) => s.camp === g.camp && supRapide(s) && supOk(g.crea, s.n));
    const reco = list.filter((s) => s.prof && norm(s.prof).includes(norm(pname)));
    const reco2 = reco.filter((s) => !/éventuellement/.test(s.prof) || norm(s.prof.split('(')[0]).includes(norm(pname)));
    const item = (s) => supDrawer(s, 'sup');
    body = SUP_AIDE + (reco2.length ? `<div class="list-h">Conseillés pour un ${pname}</div>` + reco2.map(item).join('') : '') +
      (list.length > reco2.length ? `<div class="list-h">${reco2.length ? 'Les autres' : 'Tous'}</div>` : '') + list.filter((s) => !reco2.includes(s)).map(item).join('');
  } else if (g.step === 'supMesure') {
    title = 'Le supérieur';
    const t = R.TYPES[g.type];
    const list = R.SUPERIEURS.filter((s) => s.camp === t.camp && supOk(g.crea, s.n));
    body = SUP_AIDE + `<button class="choice" data-g="supM" data-v=""><span><b>Aucun / plus tard</b></span></button>` + list.map((s) => supDrawer(s, 'supM')).join('');
  } else if (g.step === 'spe') {
    title = 'Spécialités et langues';
    const c = g.c;
    const fields = []; const alt = R.PROFILS[g.profil].alt;
    for (const [n, t] of Object.entries(c.tal)) if (t.spe !== undefined && t.choix) fields.push(F.text('spe:' + n, `${n} — spécialité au choix`, t.spe));
    c.langues.forEach((l, i) => fields.push(F.text('lang:' + i, `Langue ${i + 1}`, l === 'au choix' ? '' : l, '', 'placeholder="au choix"')));
    c.multi.forEach((m, i) => fields.push(F.text('multi:' + i, m.t, m.label)));
    const altHtml = alt ? `<div class="list-h">Talent au choix de l'${esc(c.profil)}</div>${alt.map((x, i) => { const [m] = R.parseMods(x); return `<button class="choice ${i === (g.alt || 0) ? 'on' : ''}" aria-pressed="${i === (g.alt || 0)}" data-g="alt" data-v="${i}"><span><b>${esc(m.t)}</b><small>${sgn(m.g)}, spécialité ${sgn(m.s)} (généralement ${esc(m.spe)})</small></span></button>`; }).join('')}<div class="list-h">Précisions</div>` : '';
    body = altHtml + `<p class="small muted">Les spécialités proposées sont celles « généralement » choisies par les serviteurs ; tu peux les changer. On ne peut avoir qu'une spécialité par talent.</p><div class="grid g2">${fields.join('') || '<p>Rien à préciser.</p>'}</div>`;
    foot = `<button class="btn pri" data-g="speOk">Continuer</button>`;
  } else if (g.step === 'pouvoirs') {
    title = 'Les pouvoirs';
    const c = g.c; const sup = R.supByName(c.superieur);
    body = `<p><b>Pouvoirs de ${esc(sup.n)}</b> : ${esc(sup.pw)}${sup.pp ? ` (+${sup.pp} PP)` : ''}</p>
      <p class="small muted">Puis deux tirages d66 sur la table du profil ${esc(R.PROFILS[g.profil].n)} (un doublon ou une ligne interdite à ton camp se relance).</p>
      ${g.rolls.map((r, i) => `<div class="choice" style="align-items:center"><div class="die ${r ? '' : 'u'}" style="width:48px;height:48px;font-size:22px">${r ? r.d66 : '?'}</div><span style="flex:1"><b>${r ? esc(r.n) + (r.l ? ' ' + r.l : '') : 'Pas encore tiré'}</b>${r ? `<small>${r.pp ? '+' + r.pp + ' PP' : 'pas de PP bonus'}${r.plus ? ' · ' + esc(r.plus) : ''}${r.note ? ' · ' + esc(r.note) : ''}</small>` : ''}</span></div>`).join('')}
      <div class="row"><button class="btn pri" data-g="roll">${icon('die')} ${g.rolls.every(Boolean) ? 'Relancer les deux' : 'Lancer les dés'}</button><button class="btn" data-g="pickPow">Choisir sur la table (MJ)</button></div>`;
    foot = g.rolls.every(Boolean) ? `<button class="btn pri" data-g="powOk">Continuer</button>` : '';
  } else if (g.step === 'nom') {
    title = 'Dernière touche';
    const c = g.c;
    body = `<div class="grid">${F.text('gnom', 'Nom du personnage', c.nom)}${F.text('gcorps', 'Corps d\'accueil / identité humaine', c.identite.corps)}</div>
      ${g.infil ? `<div class="field" style="margin-top:10px"><label for="gcouv">Ta couverture : tu te fais passer pour ${INFILTRES[g.infil].faux === 'demon' ? 'un démon' : 'un ange'} de</label><select id="gcouv"><option value="">— à choisir —</option>${(() => { const f = INFILTRES[g.infil].faux; const l = supsCamp(f, table.crea(g.table)); return l.length ? l : supsCamp(f); })().map((s) => `<option value="${esc(s.n)}">${esc(s.n)} — ${esc(s.titre)}</option>`).join('')}</select></div>` : ''}
      ${g.method !== 'mesure' && c.creation !== 'crea' ? `<p class="small muted">Bilan : ${R.bilan(c).total} PA (référence : ${R.TYPES[c.type].pa} PA).</p>` : ''}
      ${['ange', 'demon'].includes(c.type) && g.method === 'mesure' ? `<label class="small"><input type="checkbox" id="gavert"> +5 PA en commençant avec un avertissement</label>` : ''}`;
    foot = `<button class="btn pri" data-g="finish">${icon('check')} ${g.method === 'rapide' ? 'Créer' : 'Créer et répartir les PA'}</button>`;
  }
  const back = g.step !== 'type' ? `<button class="btn ghost" data-g="back">Retour</button>` : '';
  dlg.innerHTML = `<div class="dlg-h"><h2>${title}</h2><button class="ibtn" data-g="close">${icon('x')}</button></div><div class="dlg-b">${body}</div><div class="dlg-f">${back}<span class="spacer"></span>${foot}</div>`;
  if (!dlg.open) dlg.showModal();
  dlg.onclick = genClick;
}
function genClick(e) {
  const b = e.target.closest('[data-g]'); if (!b) return;
  const g = gen; const a = b.dataset.g; const v = b.dataset.v;
  const go = (s) => { (g.hist ||= []).push(g.step); g.step = s; drawGen(); };
  if (a === 'close') { closeDlg(); gen = null; return; }
  if (a === 'back') { g.step = g.hist.pop(); drawGen(); return; }
  if (a === 'type') {
    g.type = v; g.camp = R.TYPES[v].camp;
    if (R.TYPES[v].tiers) return go('tier');
    if (v === 'ange' || v === 'demon') return go('method');
    g.method = 'mesure';
    if (R.TYPES[v].sup || R.TYPES[v].camp !== 'neutre') return go('supMesure');
    g.c = customCreate(g); return go('nom');
  }
  if (a === 'tier') {
    g.tier = +v; g.method = 'mesure';
    if (R.TYPES[g.type].sup) return go('supMesure');
    g.c = customCreate(g); return go('nom');
  }
  if (a === 'method') { g.method = v; return go(v === 'mesure' ? 'supMesure' : 'profil'); }
  if (a === 'profil') { g.profil = +v; g.variant = +b.dataset.var; return go('sup'); }
  if (a === 'sup') { g.alt = 0; g.c = quickCreate(g.type, g.profil, g.variant, v); g.rolls = [null, null]; return go('spe'); }
  if (a === 'supM') { g.sup = v; g.c = customCreate(g); return go('nom'); }
  if (a === 'speOk') { readSpe(g.c); return go('pouvoirs'); }
  if (a === 'alt') {
    if (+v === (g.alt || 0)) return;
    // Le personnage est recalculé avec l'autre talent ; ce qui a déjà été saisi est gardé
    const swap = R.PROFILS[g.profil].alt.map((x) => R.parseMods(x)[0].t);
    g.alt = +v; g.c = quickCreate(g.type, g.profil, g.variant, g.c.superieur, g.alt);
    readSpe(g.c, swap); return drawGen();
  }
  if (a === 'roll') { rollPowers(g); return drawGen(); }
  if (a === 'pickPow') {
    const table = R.TABLES_POUVOIRS[R.PROFILS[g.profil].n];
    const items = table.map((r) => ({ r, label: (r.a === r.b ? r.a : r.a + '–' + r.b) + ' : ' + r.n, sub: '' }));
    const slot = g.rolls[0] ? 1 : 0;
    chooseList('Pouvoir ' + (slot + 1), items, ({ r }) => {
      const x = R.tirageLigne(r, g.camp, g.c.superieur);
      if (!x) { toast('Ce pouvoir est interdit à ton camp'); } else g.rolls[slot] = { ...x, d66: r.a };
      drawGen();
    }, { search: false });
    return;
  }
  if (a === 'powOk') { applyRolledPowers(g); return go('nom'); }
  if (a === 'finish') {
    const c = g.c;
    if (g.infil) {
      const s = dlg.querySelector('#gcouv').value; if (!s) return toast('Choisis ta couverture');
      c.couverture = { superieur: s };
    }
    c.nom = dlg.querySelector('[name=gnom]').value.trim() || 'Sans nom';
    c.identite.corps = dlg.querySelector('[name=gcorps]').value.trim();
    const av = dlg.querySelector('#gavert');
    if (av && av.checked) { c.avertissement = true; c.limitations.push({ k: 'Avertissement', txt: 'Avertissement de départ (+5 PA à la création)' }); }
    if (g.method === 'inter') c.creation = 'crea';
    c.pfCur = R.annexes(c).pf; c.ppCur = R.ppMax(c);
    c.updatedAt = Date.now();
    store.add(c); closeDlg(); gen = null;
    if (g.table) {
      table.share(c, g.table).then((name) => { store.save(); render(); toast(`${c.nom} rejoint la table « ${name} »`); })
        .catch((e) => { c.tableErr = errText(e); toast('Partage avec la table impossible : ' + errText(e)); });
    }
    ui.screen = 'perso'; localStorage.setItem('insmv.screen', 'perso');
    ui.tab = 'fiche';
    ui.mode = c.creation === 'crea' ? 'crea' : 'normal';
    render();
    toast(c.creation === 'crea' ? 'Répartis tes PA avec les boutons + et –, puis « Terminer la création »' : 'Personnage créé !');
  }
}
// Reporte dans la fiche les spécialités et langues saisies (sauf celles des talents de skip)
function readSpe(c, skip = []) {
  dlg.querySelectorAll('input').forEach((inp) => {
    const [k, key] = inp.name.split(':');
    if (k === 'spe' && c.tal[key] && !skip.includes(key)) c.tal[key].spe = inp.value.trim() || c.tal[key].spe;
    if (k === 'lang') c.langues[+key] = inp.value.trim() || 'au choix';
    if (k === 'multi') c.multi[+key].label = inp.value.trim();
  });
}
// alt = 1 : le second talent au choix du profil remplace le premier (Érudit : Technique au lieu de Science)
function quickCreate(type, pi, vi, supName, alt = 0) {
  const c = R.blankCharacter(type);
  const p = R.PROFILS[pi]; const sup = R.supByName(supName);
  c.superieur = supName; c.profil = p.v[vi][0]; c.creation = 'rapide';
  const keys = ['fo', 'ag', 'pe', 'vo', 'pr', 'foi'];
  keys.forEach((k, i) => { c.car[k] = 4 + (p.c[vi][i] || 0) + (sup.c[i] || 0); });
  const apply = (mods) => {
    for (const m of mods) {
      if (m.langues) { c.langues.push(...m.langues); continue; }
      const def = R.talentDef(m.t);
      if (def?.kind === 'm') { c.multi.push({ t: m.t, label: m.spe || '', r: m.s ?? m.g ?? 0 }); continue; }
      const t = (c.tal[m.t] ||= { r: 0 });
      t.r = (+t.r || 0) + (m.g || 0);
      if (m.s != null) {
        if (!t.spe || (t.choix && !m.choix)) t.spe = m.spe || t.spe || '';
        t.sr = (+t.sr || 0) + m.s;
        if (m.choix && t.choix !== false) t.choix = true;
        if (!m.choix) t.choix = false;
      }
    }
  };
  apply(R.parseMods(p.tp, vi)); apply(R.parseMods(alt ? p.ts.replace(p.alt[0], p.alt[alt]) : p.ts, vi));
  apply(R.parseMods(sup.tp)); apply(R.parseMods(sup.ts));
  for (const [n, t] of Object.entries(c.tal)) if (t.spe !== undefined && (+t.sr || 0) < (+t.r || 0)) t.sr = t.r;
  c.langues = [...new Set(c.langues.filter((l) => l !== 'au choix'))].concat(c.langues.filter((l) => l === 'au choix'));
  for (const s of (sup.pw || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = s.match(/^(.*?)\s*(\d+)?$/);
    const def = R.powerDef(m[1]);
    c.pouvoirs.push({ n: m[1], r: m[2] && !def?.a?.inv ? +m[2] * 2 : 0 });
  }
  c.ppBonus = sup.pp || 0;
  if (sup.avantage) c.possessions = sup.avantage;
  return c;
}
function rollPowers(g) {
  const table = R.TABLES_POUVOIRS[R.PROFILS[g.profil].n];
  const have = new Set(g.c.pouvoirs.map((p) => p.n));
  g.rolls = [null, null];
  for (let i = 0; i < 2; i++) {
    for (let tries = 0; tries < 50; tries++) {
      const d66 = R.d6() * 10 + R.d6();
      const x = R.tirageLigne(R.lookupTable(R.PROFILS[g.profil].n, d66), g.camp, g.c.superieur);
      if (!x || have.has(x.n) || g.rolls.some((r) => r && r.n === x.n)) continue;
      g.rolls[i] = { ...x, d66 };
      break;
    }
  }
}
function applyRolledPowers(g) {
  const c = g.c; let bonus = c.ppBonus || 0;
  for (const r of g.rolls) {
    const def = R.powerDef(r.n);
    c.pouvoirs.push({ n: r.n, r: r.l && !def?.a?.inv ? r.l * 2 : 0 });
    if (r.plus) c.pouvoirs.push({ n: r.plus, r: 0 });
    bonus += r.pp || 0;
  }
  const base = R.annexes(c).ppBase;
  c.ppBonus = Math.max(0, Math.min(bonus, 15 - base));
}
function customCreate(g) {
  const c = R.blankCharacter(g.type);
  c.tier = g.tier || 0; c.superieur = g.sup || ''; c.creation = 'crea';
  const t = R.TYPES[g.type];
  if (g.type === 'psi') c.tal['Pouvoirs psychiques'] = { r: 0 };
  for (const n of t.free || []) c.pouvoirs.push({ n, r: R.powerDef(n)?.a?.inv ? 0 : 2, free: true });
  return c;
}

// ================= Menus =================
// Sélecteur hiérarchique (comme Dragonbane) : un bloc par table — mener la partie si j'en suis le MJ,
// mes personnages qui y jouent, nouveau personnage dans cette table — puis les personnages sans table.
function charsDialog() {
  const list = store.list(); const tables = table.list();
  const inMJ = ui.screen === 'mj'; const cur = inMJ ? null : C();
  const row = (c) => `<button class="choice ${c.id === cur?.id ? 'on' : ''}" data-dact="sel" data-id="${c.id}">${crest(c)}<span><b>${esc(c.nom || 'Sans nom')}</b><small>${esc(R.typeOf(vue(c)).n)}${vue(c).superieur ? ' · ' + esc(vue(c).superieur) : ''}</small></span></button>`;
  const blocks = tables.map((t) => {
    const chars = list.filter((c) => c.table === t.id); const active = inMJ && table.openId === t.id;
    return `<section class="pick-group ${active || chars.some((c) => c.id === cur?.id) ? 'active' : ''}">
      <div class="pick-head"><b>${esc(t.name)}</b><small>code ${esc(t.id)}${t.mj ? ' · 👑 tu es le MJ' : ''}</small></div>
      ${t.mj ? `<button class="choice ${active ? 'on' : ''}" data-dact="mjt" data-id="${esc(t.id)}"><span class="crest">👑</span><span><b>Mener la partie</b><small>Joueurs, Combat, Scénarios, Journal, Outils</small></span></button>` : ''}
      ${chars.map(row).join('')}
      ${t.mj ? '' : `<button class="pick-add" data-dact="newin" data-id="${esc(t.id)}">${icon('plus')} Nouveau personnage dans cette table</button>${chars.length ? '' : `<button class="pick-add" data-dact="leave" data-id="${esc(t.id)}">Retirer cette table de ma liste</button>`}`}
    </section>`;
  }).join('');
  const loose = list.filter((c) => !c.table);
  dialog('Personnages et tables', `${blocks}
    ${loose.length || !tables.length ? `<section class="pick-group ${loose.some((c) => c.id === cur?.id) ? 'active' : ''}"><div class="pick-head"><b>${tables.length ? 'Sans table' : 'Mes personnages'}</b>${tables.length ? '<small>pas partagés avec un MJ</small>' : ''}</div>
      ${loose.map(row).join('') || '<p class="small muted">Aucun personnage.</p>'}</section>` : ''}
    ${store.configured ? '<button class="pick-add" data-dact="join">Rejoindre une table avec un code</button>' : ''}
    <p class="small muted">Un personnage déjà créé rejoint une table depuis sa page « Ma table de jeu ».</p>`,
  `<button class="btn ghost" data-dact="mjhome">👑 ${inMJ ? 'Mes tables de MJ' : 'Maître de jeu…'}</button>${inMJ ? '<button class="btn ghost" data-dact="mjquit">Quitter le mode MJ</button>' : ''}<button class="btn pri" data-dact="new">${icon('plus')} Nouveau</button>`);
  // Tables de MJ créées depuis un autre appareil : on les ajoute puis on redessine le sélecteur
  table.discover().then((n) => { if (n && dlg.open && dlg.querySelector('.pick-group, .pick-head')) charsDialog(); });
}
function menuDialog() {
  const c = C();
  dialog('Menu', `
    <button class="choice" data-dact="new"><span><b>Nouveau personnage</b><small>Générateur : création rapide, intermédiaire ou sur mesure</small></span></button>
    ${c ? `<button class="choice" data-dact="export1"><span><b>Exporter ce personnage</b><small>Fichier JSON à partager ou sauvegarder</small></span></button>` : ''}
    <button class="choice" data-dact="exportAll"><span><b>Exporter tous les personnages</b></span></button>
    <button class="choice" data-dact="import"><span><b>Importer un fichier</b></span></button>
    ${c ? `<button class="choice" data-dact="print"><span><b>Imprimer la fiche</b><small>Version papier simplifiée</small></span></button>` : ''}
    ${c && c.creation !== 'crea' ? `<button class="choice" data-dact="recrea"><span><b>Reprendre en création sur mesure</b><small>Affiche le bilan des PA et les quotas</small></span></button>` : ''}
    <button class="choice" data-dact="mj"><span><b>Mode maître de jeu</b><small>Préparer scénarios et combats ; table partagée pour suivre en direct les fiches des joueurs</small></span></button>
    <button class="choice" data-dact="cloud"><span><b>Sauvegarde en ligne</b><small>${store.configured ? esc(store.status.message || 'Configurée') : 'Facultatif : synchronise entre appareils (Firebase gratuit)'}</small></span></button>
    <button class="choice" data-dact="slot"><span><b>Bandit manchot : ${slot.slotPref() ? 'activé' : 'coupé'}</b><small>Les dés du d666 tournent comme les rouleaux d'une machine à sous</small></span></button>
    <button class="choice" data-dact="sound"><span><b>Son des dés : ${slot.soundOn() ? 'activé' : 'coupé'}</b><small>Manette, rouleaux, gros lots du 111 et du 666</small></span></button>
    ${store.configured ? '<button class="choice" data-dact="notif"><span><b>Notifications</b><small>Vibreur, son, affichage par le système</small></span></button>' : ''}
    ${c ? `<button class="choice" data-dact="delete" style="border-color:#5a1a1d"><span><b style="color:#ff8a8f">Supprimer ce personnage</b></span></button>` : ''}
    <p class="small muted">Données enregistrées sur l'appareil. Règles : In Nomine Satanis / Magna Veritas 4e édition (Siroz / Asmodée), Les Petites Apocalypses, La Bible à Dudule.</p>`);
}
function cloudDialog() {
  dialog('Sauvegarde en ligne', `<p class="small">Colle la configuration web de ton projet Firebase (Paramètres du projet > Vos applications). Voir le README.</p>
    <div class="field"><label>Configuration</label><textarea id="fbcfg" style="min-height:140px">${esc(store.meta.firebase ? JSON.stringify(store.meta.firebase, null, 2) : '')}</textarea></div>`,
  `${store.userEmail ? '<button class="btn" data-dact="logout">Déconnexion</button>' : ''}<button class="btn pri" data-dact="cfgsave">Enregistrer et se connecter</button>`);
}
// ----- Connexion : compte Google ou e-mail + mot de passe (utile sur iPad / sans compte Google) -----
const authErr = (e) => ({
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect',
  'auth/wrong-password': 'E-mail ou mot de passe incorrect',
  'auth/user-not-found': 'Aucun compte avec cet e-mail',
  'auth/invalid-email': 'Adresse e-mail invalide',
  'auth/missing-password': 'Mot de passe manquant',
  'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail : connecte-toi',
  'auth/weak-password': 'Mot de passe trop court (6 caractères minimum)',
  'auth/too-many-requests': 'Trop d’essais : réessaie dans quelques minutes',
  'auth/network-request-failed': 'Pas de connexion internet',
  'auth/operation-not-allowed': 'Connexion par e-mail non activée dans Firebase (voir README)',
  'auth/popup-blocked': 'Fenêtre Google bloquée par le navigateur',
  'auth/unauthorized-domain': 'Domaine non autorisé dans Firebase (voir README)',
}[e?.code] || e?.message || 'Erreur de connexion');
function loginDialog() {
  return new Promise((resolve, reject) => {
    let mode = 'login', done = false;
    const st = { email: '', pw: '', name: '' };
    const draw = (msg = '') => {
      const isNew = mode === 'new';
      dialog(isNew ? 'Créer un compte' : 'Connexion', `
        <p class="small muted">Le compte sert à retrouver tes personnages sur tous tes appareils et à rejoindre une table de jeu.</p>
        ${isNew ? '' : `<button class="btn" id="lg-google" style="width:100%;justify-content:center">Continuer avec Google</button>
        <p class="small muted" style="text-align:center;margin:12px 0 4px">ou avec ton e-mail (iCloud, Gmail, Outlook…)</p>`}
        ${isNew ? `<div class="field"><label>Pseudo (affiché au maître de jeu)</label><input id="lg-name" autocomplete="nickname" value="${esc(st.name)}"></div>` : ''}
        <div class="field"><label>E-mail</label><input id="lg-email" type="email" autocomplete="email" autocapitalize="off" value="${esc(st.email)}"></div>
        <div class="field"><label>Mot de passe${isNew ? ' (6 caractères minimum)' : ''}</label><input id="lg-pw" type="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" value="${esc(st.pw)}"></div>
        ${msg ? `<p class="small" id="lg-msg" style="color:#ff8a8f">${esc(msg)}</p>` : ''}
        <p class="small" style="margin-bottom:0">${isNew
          ? '<a href="#" id="lg-mode">J’ai déjà un compte</a>'
          : '<a href="#" id="lg-mode">Créer un compte</a> · <a href="#" id="lg-reset">Mot de passe oublié</a>'}</p>`,
      `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="lg-ok">${isNew ? 'Créer le compte' : 'Se connecter'}</button>`);
      const $ = (id) => dlg.querySelector('#' + id);
      const keep = () => { st.email = $('lg-email').value; st.pw = $('lg-pw').value; if ($('lg-name')) st.name = $('lg-name').value; };
      const busy = (on) => dlg.querySelectorAll('button, input').forEach((el) => { if (el.dataset.dact !== 'close') el.disabled = on; });
      const finish = () => { done = true; closeDlg(); resolve(); };
      const run = async (fn) => {
        keep(); busy(true);
        try { await fn(); finish(); } catch (e) { busy(false); draw(authErr(e)); }
      };
      const submit = () => run(() => (isNew ? cloud.signUpEmail(st.email, st.pw, st.name) : cloud.signInEmail(st.email, st.pw)));
      $('lg-ok').onclick = submit;
      $('lg-pw').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
      if ($('lg-google')) $('lg-google').onclick = () => run(() => cloud.signInGoogle());
      $('lg-mode').onclick = (e) => { e.preventDefault(); keep(); mode = isNew ? 'login' : 'new'; draw(); };
      if ($('lg-reset')) $('lg-reset').onclick = async (e) => {
        e.preventDefault(); keep();
        if (!st.email.trim()) return draw('Saisis d’abord ton e-mail');
        try { await cloud.resetPassword(st.email); toast('E-mail de réinitialisation envoyé (vérifie aussi les spams)'); }
        catch (err) { draw(authErr(err)); }
      };
      (isNew ? $('lg-name') : $('lg-email')).focus();
    };
    draw();
    onRealClose(() => { if (!done) reject(Object.assign(new Error('Connexion annulée'), { code: 'auth/popup-closed-by-user' })); });
  });
}
cloud.setLoginUI(loginDialog);
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importFile() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    try { const n = store.importAll(await inp.files[0].text()); toast(`${n} personnage(s) importé(s)`); render(); } catch (e) { toast('Fichier illisible : ' + e.message); }
  };
  inp.click();
}
function printSheet() {
  const c = C(); const a = R.annexes(c);
  const w = window.open('', '_blank');
  const tal = Object.keys(c.tal).map((n) => `${n} ${L(R.talentLevel(c, n))}${c.tal[n].spe ? ` (${c.tal[n].spe} ${L(R.talentSpe(c, n))})` : ''}`).join(', ');
  w.document.write(`<html><head><meta charset="utf-8"><title>${esc(c.nom)}</title><style>body{font-family:Georgia,serif;max-width:800px;margin:20px auto;color:#111}h1{margin:0}td,th{border:1px solid #999;padding:4px 8px}table{border-collapse:collapse;margin:8px 0}</style></head><body>
  <h1>${esc(c.nom)}</h1><p>${esc(R.typeOf(vue(c)).n)}${vue(c).superieur ? ' de ' + esc(vue(c).superieur) : ''} · grade ${c.grade || 0}</p>
  <table><tr>${R.CARACS.map((k) => `<th>${R.caracName(c, k.k)}</th>`).join('')}</tr><tr>${R.CARACS.map((k) => `<td>${L(c.car[k.k])}</td>`).join('')}</tr></table>
  <p><b>PF</b> ${a.pf} · <b>PP</b> ${R.ppMax(c)} · <b>BL</b> ${a.bl} / <b>BG</b> ${a.bg} / <b>BF</b> ${a.bf} / <b>MS</b> ${a.ms}</p>
  <p><b>Talents</b> (autres au niveau de base) : ${esc(tal)}${c.multi.length ? ', ' + c.multi.map((m) => `${m.t} (${m.label}) ${L(2 + m.r)}`).join(', ') : ''}</p>
  <p><b>Langues</b> : ${esc(c.langues.join(', ') || '—')}</p>
  <p><b>Pouvoirs</b> : ${esc(c.pouvoirs.filter((p) => !couvert(c) || p.n !== infiltre(c).pouvoir).map((p) => p.n + (p.r ? ' ' + L(p.r) : '')).join(', '))}</p>
  <p><b>Armes</b> : ${esc(c.armes.filter((x) => !isBare(x)).map((x) => `${x.n} (préc. ${sgn(x.prec)}, puiss. ${sgn(x.puis)})`).join(', ') || '—')}</p>
  ${(c.sac || []).length ? `<p><b>Équipement</b> : ${esc(c.sac.map((x) => (x.nb ?? 1) > 1 ? `${x.n} ×${x.nb}` : x.n).join(', '))}</p>` : ''}${c.magie?.length ? `<p><b>Objets magiques</b> : ${esc(c.magie.map((o) => o.n).join(', '))}</p>` : ''}${c.servants?.length ? `<p><b>Serviteurs</b> : ${esc(c.servants.map((s) => s.max > 1 ? `${s.n} (${s.nb})` : s.n).join(', '))}</p>` : ''}<p><b>Possessions</b> : ${esc(c.possessions)}</p>${vieAnswers(c).some(([, v]) => v) ? `<p><b>Vie privée</b> : ${esc(vieAnswers(c).filter(([, v]) => v).map(([x, v]) => `${x.q} : ${x.opts.find((o) => o.k === v)?.t || v}`).join(' ; '))}</p>` : ''}${c.vie?.bg ? `<p><b>Background</b> : ${esc(c.vie.bg)}</p>` : ''}<p><b>Notes</b> : ${esc(c.notes)}</p>
  <script>print()<\/script></body></html>`);
  w.document.close();
}

// ================= Table de jeu : côté joueur =================
function ago(t) {
  if (!t) return '—';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'à l\'instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : 'le ' + new Date(t).toLocaleDateString('fr-FR');
}
const tableLink = (id, infil = '') => `${location.origin}${location.pathname}?table=${encodeURIComponent(id)}${infil ? '&infiltre=' + infil.toLowerCase() : ''}`;
// Code saisi ou lien collé : { code, infil }
function readInvite(txt) {
  const p = new URLSearchParams(/[?&]table=/i.test(txt) ? txt.slice(txt.indexOf('?')) : '');
  const inf = (p.get('infiltre') || '').toLowerCase();
  return { code: p.get('table') || txt, infil: Object.keys(INFILTRES).find((k) => k.toLowerCase() === inf) || '' };
}
// Rejoindre une table avec le code du MJ (ou son lien d'invitation), sans avoir de personnage
function joinDialog(code = '', msg = '', infil = '') {
  dialog('Rejoindre une table', `<p class="small muted">Saisis le code donné par ton maître de jeu. Tu créeras ensuite ton personnage avec les choix prévus pour sa campagne. Il faut un compte (Google ou e-mail).</p>
    <div class="field"><label for="join-code">Code de la table (ou lien d’invitation)</label><input id="join-code" value="${esc(code)}" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.15em"></div>
    ${msg ? `<p class="small" role="alert" style="color:#ff8a8f">${esc(msg)}</p>` : ''}`,
  '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="join-ok">Rejoindre</button>');
  const inp = dlg.querySelector('#join-code'); const ok = dlg.querySelector('#join-ok');
  const go = async () => {
    const v = inp.value; ok.disabled = true; ok.textContent = 'Connexion…';
    const inv = readInvite(v); const inf = inv.infil || infil;
    try { const t = await table.join(inv.code); store.sync(); render(); joinedDialog(t, inf); } catch (e) { joinDialog(inv.code, errText(e), inf); }
  };
  ok.onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter' && !ok.disabled) go(); };
  if (!code) inp.focus();
}
function joinedDialog(t, infil = '') {
  if (infil) {
    return dialog(esc(t.name), `<div class="gen-table"><b>🤫 Pour toi seul</b><p>${esc(missionTxt(infil))}</p></div>${t.crea?.mot ? `<div class="gen-table"><b>Le mot du MJ</b><p>${esc(t.crea.mot)}</p></div>` : ''}
      <button class="choice" data-dact="newinf" data-id="${esc(t.id)}" data-v="${infil}">${icon('plus')}<span><b>Créer mon infiltré</b><small>Tu choisiras aussi ta couverture. Seul le MJ connaîtra la vérité.</small></span></button>
      <p class="small muted">Si tu préfères le faire plus tard, garde le lien du MJ : c'est lui qui ouvre cette création.</p>`, '<button class="btn" data-dact="close">Plus tard</button>');
  }
  const libres = store.list().filter((c) => !c.table); const crea = t.crea;
  const types = crea?.types ? crea.types.map((k) => R.TYPES[k]?.n).filter(Boolean).join(', ') : '';
  dialog(esc(t.name), `<p>Tu as rejoint la table.</p>${crea?.mot ? `<div class="gen-table"><b>Le mot du MJ</b><p>${esc(crea.mot)}</p></div>` : ''}
    ${types ? `<p class="small muted">Personnages possibles : ${esc(types)}.</p>` : ''}
    <button class="choice" data-dact="newin" data-id="${esc(t.id)}">${icon('plus')}<span><b>Créer mon personnage</b><small>Il sera partagé avec le MJ à la fin de la création</small></span></button>
    ${libres.length ? `<div class="list-h">Ou venir avec un personnage existant</div>${libres.map((c) => { const h = horsListe(c, crea); return `<button class="choice" data-dact="sharein" data-id="${esc(t.id)}" data-char="${esc(c.id)}">${crest(c)}<span><b>${esc(c.nom || 'Sans nom')}</b><small>${esc(R.typeOf(vue(c)).n)}${vue(c).superieur ? ' · ' + esc(vue(c).superieur) : ''}${h.length ? ' · hors des choix du MJ' : ''}</small></span></button>`; }).join('')}` : ''}`,
  '<button class="btn" data-dact="close">Plus tard</button>');
}
function tableStatus(c) { return c.tableErr ? 'Erreur : ' + c.tableErr : c.tableSent ? 'Dernier envoi ' + ago(c.tableSent) : 'Envoi en cours…'; }
function renderTableCard(c) {
  if (!store.configured) return '';
  return `<section class="card">
    <h2>Table de jeu <span class="tag">partage avec le MJ</span></h2>
    ${c.table ? `<p style="margin-top:0">Fiche partagée avec la table <b>${esc(c.tableName || c.table)}</b> (code <span class="type">${esc(c.table)}</span>).<br>
      <span class="small muted" id="table-status">${esc(tableStatus(c))}</span></p>
      ${horsListe(c, table.crea(c.table)).length ? `<p class="small"><span class="badge no">Hors liste</span> ${esc(horsListe(c, table.crea(c.table)).join(', '))} : ce n’est pas dans les choix du MJ pour cette campagne. Parles-en avec lui.</p>` : ''}
      <label class="small"><input type="checkbox" data-act="table-private" ${c.notesPrivees ? 'checked' : ''}> Ne pas montrer mes notes au MJ</label>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-act="table-push">Envoyer maintenant</button><button class="btn sm danger" data-act="table-stop">Arrêter le partage</button></div>`
    : `<div class="row"><input class="inp" id="table-code" style="max-width:170px;text-transform:uppercase" placeholder="Code de la table" autocomplete="off"><button class="btn pri" data-act="table-share">Partager ma fiche</button></div>`}
    ${rappel('table', `Le MJ voit ta fiche en lecture seule (caractéristiques, talents, pouvoirs, PF, PP, blessures…) ; elle se met à jour toute seule quelques secondes après chaque modification.`, 'Aide')}
  </section>`;
}

// ================= Table de jeu : écran du maître de jeu =================
// Manuel utilisateur : rubriques repliables, version joueur ou maître de jeu
function helpDialog(who) {
  const mj = who === 'mj';
  const list = mj ? MANUEL_MJ : MANUEL_JOUEUR;
  dialog(mj ? 'Manuel du maître de jeu' : 'Manuel du joueur', `<div class="manuel">
    ${list.map((r, i) => `<details${i === 0 ? ' open' : ''}><summary>${r.titre}</summary><div class="manuel-b">${r.html}</div></details>`).join('')}
  </div>`);
}
// Mot de passe du mode MJ (si un verrou est défini dans config.js), demandé une fois par appareil
function mjPasswordDialog() {
  return new Promise((resolve) => {
    let ok = false;
    const draw = (msg = '') => {
      dialog('Mode maître de jeu', `<p class="small muted">Réservé au maître de jeu : saisis le mot de passe MJ. Il ne sera plus demandé sur cet appareil.</p>
        <div class="field"><label>Mot de passe MJ</label><input id="mjpw" type="password" autocomplete="off"></div>
        ${msg ? `<p class="small" style="color:#ff8a8f;margin-bottom:0">${esc(msg)}</p>` : ''}`,
      `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="mjpw-ok">Entrer</button>`);
      const inp = dlg.querySelector('#mjpw'); inp.focus();
      const go = async () => {
        try {
          if (await mjLock.tryUnlock(inp.value)) { ok = true; closeDlg(); resolve(true); } else draw('Mot de passe incorrect');
        } catch (e) { draw(e.message); }
      };
      dlg.querySelector('#mjpw-ok').onclick = go;
      inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    };
    draw();
    onRealClose(() => { if (!ok) resolve(false); });
  });
}
function enterMJ(opts = {}) {
  if (!mjLock.unlocked) { mjPasswordDialog().then((ok) => { if (ok) enterMJ(opts); }); return; }
  ui.screen = 'mj'; localStorage.setItem('insmv.screen', 'mj');
  if (opts.table && store.configured) {
    if (table.openId !== opts.table) { table.open(opts.table); ui.mjChar = null; ui.mjTab = 'vue'; }
    ui.mjSec = 'joueurs'; localStorage.setItem('insmv.mjsec', 'joueurs');
  }
  table.discover();
  if (store.configured && table.openId && !table.current) table.open(table.openId);
  render(); window.scrollTo(0, 0);
}
const MJ_SECS = [['joueurs', 'Joueurs', 'user'], ['combat', 'Combat', 'sword'], ['scen', 'Scénarios', 'book'], ['journal', 'Journal', 'list'], ['outils', 'Outils', 'box']];
// Outils du MJ : tables aléatoires et bestiaire (types d'ennemis réutilisables)
function renderOutils() {
  if (ui.npcEdit?.type) { const t = scen.getType(ui.npcEdit.type); if (t) return renderNpcEdit(null, null, t); ui.npcEdit = null; }
  return `${renderAlea()}${renderBestiaire()}`;
}
function renderMJ() {
  const t = table.current; const openId = store.configured ? table.openId : null;
  if (!MJ_SECS.some(([k]) => k === ui.mjSec)) ui.mjSec = 'joueurs';
  scen.setTable(openId); // les choix notés au journal sont rattachés à la table ouverte
  const s = ui.mjSec === 'scen' ? scen.get(ui.scenId) : null;
  const tName = openId ? (t?.name || table.list().find((x) => x.id === openId)?.name || 'Connexion…') : null;
  const sub = openId ? `Maître de jeu · code ${openId}` : store.configured ? 'Maître de jeu · aucune table ouverte' : 'Maître de jeu · hors ligne';
  const body = ui.mjSec === 'journal' ? renderMJJournal() : ui.mjSec === 'outils' ? renderOutils() : ui.mjSec === 'scen' ? renderScen(s) : ui.mjSec === 'combat' ? renderMJCombat()
    : !store.configured ? `<section class="card"><h2>Table partagée</h2><p>La table de jeu partagée passe par la sauvegarde en ligne (Firebase) : chacun se connecte avec son compte Google ou un e-mail et un mot de passe.</p>
      <div class="row"><button class="btn pri" data-act="mj-cloud">${icon('cloud')} Configurer la sauvegarde en ligne</button></div>
      <p class="small muted" style="margin-bottom:0">Les <b>scénarios</b> (scènes, combats préparés, PNJ) fonctionnent sans connexion.</p></section>`
    : openId ? renderMJTable() : renderMJTables();
  return `<header class="top">
    <button class="ibtn" data-act="chars" title="Personnages et tables">${icon('folder')}</button>
    <div class="who click" data-act="chars" title="Changer de table ou de personnage"><h1>👑 ${esc(tName || 'Maître de jeu')} <span class="caret">▾</span></h1><div class="sub">${esc(sub)}</div></div>
    ${mjLock.enabled ? `<button class="ibtn" data-act="mj-lock" title="Verrouiller le mode MJ sur cet appareil">${icon('x')}</button>` : ''}
    ${store.configured ? `<button class="ibtn" data-act="notif" title="Notifications">${icon('bell')}</button>` : ''}
    <button class="ibtn" data-act="help" data-v="mj" title="Manuel du maître de jeu">${icon('help')}</button>
    <button class="ibtn" data-act="freeroll" title="Lancer les dés">${icon('die')}</button>
  </header>
  <main class="large">${body}</main>
  <nav class="tabs">${MJ_SECS.map(([k, l, ic]) => `<button class="${ui.mjSec === k ? 'on' : ''}" data-act="mj-sec" data-v="${k}">${icon(ic)}${l}</button>`).join('')}</nav>`;
}
// ---- Tables aléatoires du MJ (js/data/tables-mj.js) ----
// Jet selon le dé de la table ; mod : modificateur ajouté aux jets additionnés (d6, 2d6, 3d6)
function rollTable(t, mod = 0) {
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  const pick = (n) => 1 + Math.floor(Math.random() * n);
  switch (t.de) {
    case 'd66': return d6() * 10 + d6();
    case 'd666': return d6() * 100 + d6() * 10 + d6();
    case '2d6': return d6() + d6() + mod;
    case '3d6': return d6() + d6() + d6() + mod;
    case 'd6': return d6() + mod;
    default: return pick(t.lignes.length); // d26, liste : une ligne au hasard (rang)
  }
}
// Ligne correspondant au jet : « 3 », « 1-2 », « 11-14 », « 12+ », « -1 » ; pour une liste, le rang
function tableRow(t, v) {
  if (!['d6', '2d6', '3d6', 'd66', 'd666'].includes(t.de)) return t.lignes[v - 1];
  const rows = t.lignes.map((r) => {
    const s = String(r.d).trim(); let m;
    if ((m = s.match(/^(-?\d+)\s*\+$/))) return [r, +m[1], Infinity];
    if ((m = s.match(/^(-?\d+)\s*[-–à]\s*(-?\d+)$/))) return [r, +m[1], +m[2]];
    if ((m = s.match(/^(-?\d+)\s*-$|^-\s*(\d+)$/))) return [r, -Infinity, +(m[1] || -m[2])];
    return [r, +s, +s];
  });
  const hit = rows.find(([, a, b]) => v >= a && v <= b);
  if (hit) return hit[0];
  // hors table (modificateurs) : première ou dernière ligne
  return v < rows[0][1] ? rows[0][0] : rows[rows.length - 1][0];
}
// Tables écrites pour des scénarios des livres : table → fichiers des scénarios (s.livre des copies)
// (avec les éditions 2026 : fichiers « 2026-<scénario d'origine> »)
const FI = (n) => SCENARIOS_LIVRES.filter((x) => /^(2026-)?fire-and-ice-\d+/.test(x.file) && (!n || n.includes(+x.file.match(/fire-and-ice-(\d+)/)[1]))).map((x) => x.file);
const AND26 = (...l) => l.flatMap((f) => [f, `2026-${f}`]);
const TABLE_SCENS = {
  'evenements-guerre': AND26('livret-mv-2-notre-peuple-vaincra'),
  'incidents-centre-de-tri': FI(),
  'trouver-chez-regis': FI([6, 11]),
  'theories-pink-queens': AND26('jesus-reviens-3-new-york'),
};
const scenNom = (file) => SCENARIOS_LIVRES.find((x) => x.file === file)?.nom || file;
function tableScenTxt(t) {
  const l = TABLE_SCENS[t.id]; if (!l) return '';
  const fi = l.length > 2 && l.every((f) => /^(2026-)?fire-and-ice/.test(f));
  return ` · <b>scénario${l.length > 1 ? 's' : ''} : ${esc(fi ? 'campagne Fire and Ice' : l.map(scenNom).join(', '))}</b>`;
}
// Tables d'un scénario : celles du livre (selon son fichier d'origine) puis celles ajoutées par le MJ
const bookTables = (s) => (s.livre ? TABLES_MJ.filter((t) => TABLE_SCENS[t.id]?.includes(s.livre)) : []);
const tableById = (id) => TABLES_MJ.find((t) => t.id === id);
function renderScenTables(s) {
  const book = bookTables(s); const mine = (s.tables || []).map(tableById).filter(Boolean).filter((t) => !book.includes(t));
  if (!book.length && !mine.length) return '';
  return `<section class="card"><h2>Tables aléatoires <span class="tag">${book.length + mine.length}</span></h2>
    ${book.map((t) => aleaCard(t)).join('')}
    ${mine.map((t) => aleaCard(t, `<button class="btn sm ghost" data-act="sc-tab-del" data-key="${esc(t.id)}">Retirer</button>`)).join('')}
    <div class="row"><button class="btn sm" data-act="sc-tab-add">${icon('plus')} Ajouter une table</button></div>
    ${book.length ? rappel('sctab', 'Les tables écrites pour ce scénario sont reliées automatiquement.', 'Aide') : ''}</section>`;
}
function sceneTables(s, sc) {
  const l = (sc.tables || []).map(tableById).filter(Boolean); if (!l.length) return '';
  return `<div style="margin-top:8px"><div class="small muted" style="margin-bottom:4px">Tables de la scène</div>${l.map((t) => aleaCard(t, `<button class="btn sm ghost" data-act="sc-tab-del" data-scene="${esc(sc.id)}" data-key="${esc(t.id)}">Retirer</button>`)).join('')}</div>`;
}
function addTableDialog(s, sc) {
  const have = new Set([...(sc ? sc.tables || [] : [...(s.tables || []), ...bookTables(s).map((t) => t.id)])]);
  const items = TABLES_MJ.filter((t) => !have.has(t.id)).map((t) => ({ t, label: t.nom, sub: `${t.groupe} · ${t.livre}${t.usage ? ' — ' + t.usage : ''}` }));
  chooseList(sc ? `Table pour « ${sc.nom} »` : 'Table pour le scénario', items, ({ t }) => {
    const o = sc || s; (o.tables ||= []).push(t.id); scen.save(s); render();
  });
}
const aleaRes = (t) => { const r = ui.aleaRes?.[t.id]; return r ? `<div class="alea-res"><b>${esc(t.de === 'liste' || t.de === 'd26' ? String(r.row?.d ?? '') : String(r.v))}</b> ${esc(r.row?.t || '—')}${r.row?.camp ? ` ${campTag(r.row.camp)}` : ''}
      <div class="row" style="margin-top:6px"><button class="btn sm" data-act="mj-alea-roll" data-key="${esc(t.id)}">Relancer</button><button class="btn sm ghost" data-act="mj-alea-note" data-key="${esc(t.id)}">Noter dans le journal</button></div></div>` : ''; };
const aleaRef = (t) => t.de === 'ref';
// Table en colonnes : jet, résultat (et camp si la table en a) ; la ligne tirée est surlignée
function aleaTable(t) {
  const hit = ui.aleaRes?.[t.id]?.row; const camp = t.lignes.some((r) => r.camp);
  const h = { liste: 'N°', d26: 'Lettre', ref: '' }[t.de] ?? t.de;
  return `<div class="alea-tab"><table class="ref alea">${h !== '' || camp ? `<tr><th>${esc(h || 'Cas')}</th><th>Résultat</th>${camp ? '<th>Camp</th>' : ''}</tr>` : ''}
    ${t.lignes.map((r) => `<tr${r === hit ? ' class="hit"' : ''}><td class="d">${esc(String(r.d))}</td><td>${esc(r.t)}</td>${camp ? `<td class="small">${campTag(r.camp)}</td>` : ''}</tr>`).join('')}</table></div>`;
}
function aleaCard(t, rm = '') {
  const res = aleaRes; const ref = aleaRef;
  return `<div class="pow"><div class="ph"><div class="pn">${esc(t.nom)}</div><span class="small muted">${esc(ref(t) ? 'consultation' : t.de)}</span>
      ${t.mods && !ref(t) ? `<input class="inp" type="number" style="width:64px" placeholder="mod." value="${esc(String(ui.aleaMod?.[t.id] ?? ''))}" data-alea-mod="${esc(t.id)}" title="Modificateur au jet">` : ''}
      ${ref(t) ? '' : `<button class="btn sm pri" data-act="mj-alea-roll" data-key="${esc(t.id)}">Tirer</button>`}</div>
    <div class="meta">${esc(t.livre)}${t.ref ? ', ' + esc(t.ref) : ''}${tableScenTxt(t)}${t.camp ? ` · ${campTag(t.camp)}` : ''}</div>
    ${t.usage ? `<div class="psum">${esc(t.usage)}</div>` : ''}${t.mods ? `<div class="small muted">Modificateurs : ${esc(t.mods)}</div>` : ''}
    ${res(t)}
    ${ref(t) ? '' : `<button class="btn sm ghost" data-act="toggle" data-key="al${esc(t.id)}">${ui.open['al' + t.id] ? 'Masquer la table' : 'Voir la table'}</button>`}${rm}
    ${ui.open['al' + t.id] || ref(t) ? `${aleaTable(t)}${t.note ? `<p class="small muted">${esc(t.note)}</p>` : ''}` : ''}</div>`;
}
function renderAlea() {
  const q = norm(ui.aleaQ || ''); const camp = ui.aleaCamp ?? tableCamp();
  // deux sortes : générales (toute partie) et propres à un scénario des livres ; par défaut, les générales
  const kind = ui.aleaKind || 'gen'; const isScen = (t) => !!TABLE_SCENS[t.id];
  const nScen = TABLES_MJ.filter(isScen).length;
  const ok = (t) => (kind === 'tout' || (kind === 'scen') === isScen(t)) && (!camp || !t.camp || t.camp === camp) && (!q || norm(`${t.nom} ${t.groupe} ${t.livre} ${t.usage || ''} ${t.sup || ''}`).includes(q));
  const list = TABLES_MJ.filter((t) => !t.sup && ok(t));
  const supTables = TABLES_MJ.filter((t) => t.sup && ok(t));
  const groups = [...new Set([...list.map((t) => t.groupe), ...(supTables.length ? [supTables[0].groupe] : [])])];
  const supSel = ui.aleaSup && supTables.find((t) => t.sup === ui.aleaSup) ? ui.aleaSup : supTables[0]?.sup;
  return `<section class="card"><h2>Tables aléatoires <span class="tag">${TABLES_MJ.length} tables</span></h2>
    <div class="row"><input class="inp" id="alea-q" placeholder="Rechercher une table…" value="${esc(ui.aleaQ || '')}" style="flex:1;min-width:160px">
      <select class="inp" id="alea-camp" style="max-width:150px">${[['', 'Tous les camps'], ['ange', 'Anges'], ['demon', 'Démons'], ['tiers', 'Troisième Force']].map(([v, l]) => `<option value="${v}" ${camp === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="seg" style="margin-top:8px">${[['gen', `Générales (${TABLES_MJ.length - nScen})`], ['scen', `Propres aux scénarios (${nScen})`], ['tout', 'Toutes']].map(([k, l]) => `<button class="${kind === k ? 'on' : ''}" data-act="mj-alea-kind" data-v="${k}">${l}</button>`).join('')}</div>
    ${rappel('alea', `Tables relevées dans les livres. Les tables propres à un scénario apparaissent aussi d’elles-mêmes dans ce scénario. Le résultat peut être noté dans le journal de la campagne (onglet « Choix des joueurs »).`, 'Aide')}</section>
    ${groups.map((g) => `<section class="card"><h2>${esc(g)}</h2>
      ${g === supTables[0]?.groupe ? `<div class="row" style="margin-bottom:8px"><select class="inp" id="alea-sup">${supTables.map((t) => `<option ${t.sup === supSel ? 'selected' : ''}>${esc(t.sup)}</option>`).join('')}</select></div>${supTables.filter((t) => t.sup === supSel).map((t) => aleaCard(t)).join('')}` : ''}
      <div class="lst">${list.filter((t) => t.groupe === g).map((t) => aleaCard(t)).join('')}</div></section>`).join('') || '<section class="card"><div class="empty">Aucune table</div></section>'}`;
}
function renderMJTables() {
  return `<section class="card">
    <h2>Mes tables</h2>
    ${table.mine.map((x) => `<div class="trow click" data-act="mj-open" data-key="${esc(x.id)}"><div class="tn"><b>${esc(x.name)}</b><br><small>code ${esc(x.id)}</small></div>
      <button class="ibtn" style="width:34px;height:34px" data-act="mj-forget" data-key="${esc(x.id)}" title="Oublier sur cet appareil">${icon('trash')}</button></div>`).join('') || '<div class="empty">Aucune table pour l\'instant</div>'}
    <h3>Nouvelle table</h3>
    <div class="row"><input class="inp" id="mj-name" placeholder="Nom de la campagne ou du groupe" style="flex:1;min-width:160px"><button class="btn pri" data-act="mj-create">${icon('plus')} Créer</button></div>
    <h3>Retrouver une table sur cet appareil</h3>
    <div class="row"><input class="inp" id="mj-code" placeholder="Code" style="max-width:150px;text-transform:uppercase"><button class="btn" data-act="mj-add">Ajouter</button></div>
    ${rappel('tables', `Crée une table et donne son code (ou le lien d’invitation) à tes joueurs : « Rejoindre une table avec un code » les mène à la création de leur personnage, avec les types et supérieurs que tu autorises. Leurs fiches apparaissent alors ici et se mettent à jour en direct. Chacun doit être connecté (compte Google ou e-mail).`, 'Aide')}
  </section>`;
}
function mjBar(cur, max, cls = '') {
  return `<div class="tracker"><span class="lab">${cls === 'pf' ? 'PF' : 'PP'}</span>${bar(cur, max, cls)}</div>`;
}
// ---- Camp de la table : les scénarios et tables des livres proposés s'y limitent ----
const CAMPS = [['demon', 'Démons (INS)'], ['ange', 'Anges (MV)'], ['tiers', 'Troisième Force (Petites Apocalypses)'], ['tous', 'Tous les camps']];
const campLabel = (k) => CAMPS.find((x) => x[0] === k)?.[1] || '';
const TIERS = ['psi', 'paien', 'fee', 'monstre'];
const charCamp = (x) => { const c = faux(x); return (TIERS.includes(c.type) ? 'tiers' : ['ange', 'demon'].includes(R.TYPES[c.type]?.camp) ? R.TYPES[c.type].camp : ''); }; // un infiltré compte dans le camp de sa couverture
// camp déduit des fiches partagées : tous les PJ du même camp
function autoCamp() {
  const l = [...new Set(table.characters().map((x) => charCamp(x.c)).filter(Boolean))];
  return l.length === 1 ? l[0] : '';
}
// camp en vigueur : réglé par le MJ, sinon déduit des fiches ; '' = pas de filtre
function tableCamp() {
  if (!store.configured || !table.openId) return '';
  const c = table.camp() || (table.current ? autoCamp() : '');
  return c === 'tous' ? '' : c;
}
const LIB_CAMP = { INS: 'demon', MV: 'ange', '3e Force': 'tiers' };
const libCamp = (x) => LIB_CAMP[x?.camp] || '';
const scenCamp = (s) => libCamp(SCENARIOS_LIVRES.find((x) => x.file === s.livre));
function campBar() {
  const c = tableCamp();
  return c ? `<div class="small muted" style="margin:0 0 8px">Camp de la table : ${campIco(c)} <b>${esc(campLabel(c))}</b>${table.camp() ? '' : ' (d’après les fiches)'}</div>` : '';
}
// Idées d'accroches pour le MJ, une par réponse (« camp-question-réponse ») : la vie privée qui s'invite dans la partie
const VIE_HOOKS = {
  'ange-0-a': 'Son service dans l’Administration le convoque pour une urgence de bureau… le jour de la mission.',
  'ange-0-b': 'Son métier humain le rattrape : un collègue a besoin de lui, un client important débarque.',
  'ange-1-a': 'Un client mécontent ou un contrôle fiscal menace son activité au pire moment.',
  'ange-1-b': 'Son patron exige un justificatif pour sa dernière absence : une de plus et c’est le licenciement.',
  'ange-2-a': 'Mariage, baptême ou anniversaire : toute la famille compte sur lui ce week-end.',
  'ange-2-b': 'Garde alternée : il doit récupérer les enfants à 18 h, mission ou pas.',
  'ange-2-c': 'Un oncle malade ou un cousin dans le pétrin appelle à l’aide.',
  'ange-3-a': 'Un proche le suit pour comprendre ses absences… et tombe sur une scène surnaturelle.',
  'ange-3-b': 'Un proche a engagé un détective privé (ou un démon se fait passer pour lui).',
  'ange-3-c': 'Sa famille sait : un démon l’apprend et menace de s’en servir.',
  'ange-4-a': 'À l’association, il croise une personne en détresse liée à l’affaire en cours.',
  'ange-4-b': 'Son samedi tranquille est gâché par un voisin bruyant… peut-être possédé.',
  'ange-4-c': 'Une soirée qui dérape : trou de mémoire et photos compromettantes sur les réseaux.',
  'ange-5-a': 'Le curé de sa paroisse lui confie un secret troublant.',
  'ange-5-b': 'Un serviteur de Dieu zélé lui reproche ses absences à la messe et le signale.',
  'ange-5-c': 'Ses propos ont été rapportés : un ange de Dominique enquête sur sa loyauté.',
  'demon-0-a': 'L’enquête sur la disparition de sa famille est rouverte : un inspecteur tenace frappe à sa porte.',
  'demon-0-b': 'Quelqu’un de son ancienne vie le reconnaît dans la rue.',
  'demon-0-c': 'Sa famille découvre quelque chose : un objet, une brûlure, un familier.',
  'demon-1-a': 'Un ange menace sa famille pour le faire plier.',
  'demon-1-b': 'Un parent sorti de prison ou de l’asile veut se venger.',
  'demon-1-c': 'Ses serviteurs familiaux font du zèle et attirent l’attention.',
  'demon-2-a': 'Son poste fait des envieux : un démon ambitieux veut sa place.',
  'demon-2-b': 'Séminaire obligatoire, promotion en jeu… pendant la mission.',
  'demon-2-c': 'Son supérieur lui demande un service lié à son travail.',
  'demon-2-d': 'Les égouts sont inspectés : travaux, police, chasseurs d’alligators.',
  'demon-3-a': 'Un client douteux propose un contrat trop beau pour être honnête.',
  'demon-3-b': 'Son patron exige un justificatif, un collègue fouineur pose des questions.',
  'demon-4-a': 'Témoin d’un crime, il est convoqué au commissariat.',
  'demon-4-b': 'Un indic l’a balancé : l’enquête se rapproche.',
  'demon-4-c': 'Un ancien complice réapparaît et le fait chanter.',
  'demon-4-d': 'Une battue est organisée après des témoignages sur une « bête ».',
  'demon-5-a': 'Un ami démon lui demande de couvrir une grosse bêtise.',
  'demon-5-b': 'Quelqu’un s’intéresse sincèrement à lui… ou c’est un piège d’ange.',
  'demon-5-c': 'Un pote humain est mêlé malgré lui à l’affaire en cours.',
};
// ---- Vue MJ : la vie privée des PJ de la table ----
// réponses regroupées (qui a répondu quoi), accroches, recherche dans les réponses et les backgrounds
function renderMJVie(list) {
  const q = norm(ui.vieQ || '');
  const nm = (x) => x.c.nom || x.player || 'PJ';
  const txt = (x) => norm([...vieAnswers(x.c).filter(([, v]) => v).map(([y, v]) => `${y.q} ${y.opts.find((o) => o.k === v)?.t || ''}`), x.c.vie?.bg || ''].join(' '));
  const found = q ? list.filter((x) => txt(x).includes(q)) : [];
  const empty = list.filter((x) => !vieAnswers(x.c).some(([, v]) => v) && !x.c.vie?.bg);
  const camps = ['ange', 'demon'].filter((k) => list.some((x) => vieCamp(x.c) === k));
  const block = (camp) => {
    const Q = VIE_Q[camp]; const pcs = list.filter((x) => vieCamp(x.c) === camp);
    return `<section class="card"><h2>${campIco(camp)} Vie privée des ${camp === 'ange' ? 'anges' : 'démons'} <span class="tag">${pcs.length} PJ</span></h2>
      ${Q.qs.map((y, i) => {
        const rows = y.opts.map((o) => {
          const who = pcs.filter((x) => x.c.vie?.q?.[`${camp}-${i}`] === o.k && vieAnswers(x.c).some(([z]) => z === y));
          if (!who.length) return '';
          const hook = VIE_HOOKS[`${camp}-${i}-${o.k}`];
          return `<div class="vie-r"><div class="vie-who">${who.map((x) => `<span class="pj">${crest(x.c)} ${esc(nm(x))}</span>`).join('')}</div>
            <div class="small"><b>${o.k}.</b> ${esc(o.t)}</div>
            ${hook ? `<div class="vie-hook small"><span>💡 ${esc(hook)}</span><button class="btn sm ghost" data-act="mj-vie-note" data-key="${camp}-${i}-${o.k}" data-pjs="${esc(who.map(nm).join('|'))}">Noter</button></div>` : ''}</div>`;
        }).join('');
        return rows ? `<div class="vie-q"><div class="vie-h">${esc(y.q)}</div>${rows}</div>` : '';
      }).join('') || '<div class="empty">Aucune réponse pour l’instant</div>'}</section>`;
  };
  const bgs = list.filter((x) => x.c.vie?.bg);
  return cols2([`<section class="card">
      <h2>Vie privée</h2>
      <input class="inp" id="vie-q" placeholder="Rechercher dans les réponses et les backgrounds (famille, patron, police…)" value="${esc(ui.vieQ || '')}">
      ${q ? `<div class="vie-found" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">${found.length ? found.map((x) => `<span class="pj">${crest(x.c)} ${esc(nm(x))}</span>`).join(' ') : '<span class="small muted">Aucun PJ ne correspond</span>'}</div>` : ''}
      ${empty.length ? `<p class="small" style="margin:8px 0 0"><b>Pas encore rempli</b> : ${esc(empty.map(nm).join(', '))}</p>` : ''}
      ${rappel('viemj', `Les joueurs remplissent la page <b>Ma vie privée</b> de leur portail. Ici, leurs réponses sont regroupées avec une idée d’accroche pour chacune : « Noter » la met au journal de la campagne, rattachée aux PJ concernés.`, 'Aide')}
    </section>`, ...camps.map(block), `${bgs.length ? `<section class="card"><h2>Backgrounds</h2>${bgs.map((x) => `<details class="vie-bg"><summary>${crest(x.c)} <b>${esc(nm(x))}</b></summary><p class="small" style="white-space:pre-line">${esc(x.c.vie.bg)}</p></details>`).join('')}</section>` : ''}`], [camps.length > 1 ? 2 : 1]);
}
function renderMJTable() {
  const t = table.current;
  if (!t) {
    return `<section class="card"><p>${table.error ? '⚠ ' + esc(table.error) : 'Connexion à la table…'}</p>
      <div class="row"><button class="btn" data-act="mj-close">Changer de table</button>${table.error ? '<button class="btn pri" data-act="mj-retry">Réessayer</button>' : ''}</div></section>`;
  }
  const list = table.characters();
  const sel = list.find((x) => x.id === ui.mjChar);
  if (ui.mjTab === 'fiche' && !sel) ui.mjTab = 'vue';
  const tabs = [['vue', 'Vue d\'ensemble'], ['comp', 'Comparatif'], ['vie', 'Vie privée'], ['adm', `Administration${admCount() ? ` (${admCount()})` : ''}`], ...(sel ? [['fiche', sel.c.nom || 'Fiche']] : [])];
  let body;
  if (ui.mjTab === 'adm') body = renderAdm();
  else if (!list.length) body = `<section class="card"><div class="empty">Aucune fiche partagée pour l'instant.</div><p class="small muted">Donne le code <b class="type">${esc(t.id)}</b> à tes joueurs, ou envoie-leur le lien d’invitation : ils touchent « Rejoindre une table avec un code » et créent leur personnage.</p></section>`;
  else if (ui.mjTab === 'comp') body = renderMJComp(list);
  else if (ui.mjTab === 'vie') body = renderMJVie(list);
  else if (ui.mjTab === 'fiche') body = renderMJFiche(sel);
  else body = `<div class="lst pjs">${list.map(renderMJCard).join('')}</div>`;
  return `<div class="lst"><section class="card dark">
      <div class="row"><div style="flex:1"><div class="small muted d">Code à donner aux joueurs</div><div class="type" style="font-size:28px;letter-spacing:.15em">${esc(t.id)}</div></div>
        <button class="btn sm" data-act="mj-copy">Copier le code</button><button class="btn sm pri" data-act="mj-link">Copier le lien d’invitation</button><button class="btn sm" data-act="mj-close">Changer de table</button></div>
      <div class="small muted d" style="margin-top:4px">${list.length} fiche(s) partagée(s) · mise à jour ${esc(ago(t.updatedAt))}${table.error ? ' · ⚠ ' + esc(table.error) : ''}</div>
      <div class="field" style="margin:10px 0 0"><label class="d">Camp de la table ${campIco(tableCamp())}</label><select id="mj-camp">
        <option value="" ${table.camp() ? '' : 'selected'}>Automatique${autoCamp() ? ` : ${esc(campLabel(autoCamp()))}` : ' (d’après les fiches)'}</option>
        ${CAMPS.map(([k, l]) => `<option value="${k}" ${table.camp() === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      ${rappel('camp', 'Les scénarios des livres et les tables aléatoires proposés se limitent au camp de la table.', 'Aide')}
    </section>
    ${ui.mjTab === 'vue' ? renderMJCrea(t) : ''}</div>
    <div class="seg" style="margin-bottom:10px">${tabs.map(([k, l]) => `<button class="${ui.mjTab === k ? 'on' : ''}" data-act="mj-tab" data-v="${k}">${esc(l)}</button>`).join('')}</div>
    ${body}`;
}
// ---- Création des personnages : ce que le MJ autorise à sa table ----
const infilTag = (c) => (infiltre(c) ? ` <span class="badge k-secret">🤫 Infiltré : passe pour ${infiltre(c).faux === 'demon' ? 'un démon' : 'un ange'} de ${esc(c.couverture.superieur)}</span>` : '');
const horsListeTag = (c) => { const h = horsListe(c, table.current?.state?.crea); return infilTag(c) + (h.length ? ` <span class="badge no">Hors liste : ${esc(h.join(', '))}</span>` : ''); };
const CREA_CAMPS = [['ange', 'Archanges'], ['demon', 'Princes-démons']];
const campDemande = (types, camp) => types.some((k) => R.TYPES[k]?.camp === camp && aSuperieur(k));
function renderMJCrea(t) {
  const crea = t.state?.crea || null; const all = GTYPES.flatMap(([, l]) => l);
  const types = crea?.types || all;
  const sups = CREA_CAMPS.filter(([camp]) => campDemande(types, camp)).map(([camp, lab]) => {
    const l = R.SUPERIEURS.filter((s) => s.camp === camp); const ok = l.filter((s) => supOk(crea, s.n));
    return `<p class="small"><b>${lab}</b> : ${ok.length === l.length ? 'tous' : `${ok.length} sur ${l.length} — ${esc(ok.map((s) => s.n).join(', '))}`}</p>`;
  }).join('');
  return `<section class="card crea-card"><h2>Création des personnages</h2>
    <p class="small"><b>Types</b> : ${crea?.types ? esc(types.map((k) => R.TYPES[k]?.n).filter(Boolean).join(', ')) : 'tous'}</p>${sups}
    ${crea?.mot ? `<p class="small" style="white-space:pre-line"><b>Mot aux joueurs</b> : ${esc(crea.mot)}</p>` : ''}
    <div class="row"><button class="btn sm pri" data-act="mj-crea">Choisir ce qui est permis</button><button class="btn sm" data-act="mj-infil">Inviter un infiltré…</button></div></section>`;
}
// Lien secret pour un seul joueur : il crée un infiltré et sa couverture
function infilDialog() {
  const id = table.current?.id; if (!id) return;
  dialog('Inviter un infiltré', `<p class="small muted">Envoie ce lien en privé à <b>un seul</b> joueur. Il créera un personnage de l'autre camp, avec une couverture : sa fiche affichera un faux camp et un faux supérieur, et toi seul verras « Infiltré » dans l'onglet Joueurs. Rien n'apparaît dans les règles de la table.</p>
    ${Object.entries(INFILTRES).map(([n, i]) => `<button class="choice" data-inf="${n}">${icon('copy')}<span><b>${i.faux === 'demon' ? 'Un ange parmi les démons' : 'Un démon parmi les anges'}</b><small>Agent de ${n}${supRapide(R.supByName(n)) ? '' : ' (Bible à Dudule, sur mesure seulement)'} · copier son lien</small></span></button>`).join('')}
    <p class="small muted">Un personnage de Mathias ou de Zanag déjà créé peut aussi prendre une couverture depuis sa page « Ma hiérarchie ».</p><div id="inf-out"></div>`, '<button class="btn" data-dact="close">Fermer</button>');
  dlg.querySelectorAll('[data-inf]').forEach((b) => { b.onclick = async () => {
    const url = tableLink(id, b.dataset.inf);
    try { await navigator.clipboard.writeText(url); toast(`Lien secret copié (agent de ${b.dataset.inf})`); }
    catch { dlg.querySelector('#inf-out').innerHTML = `<input class="inp" readonly value="${esc(url)}">`; }
  }; });
}
function creaDialog() {
  const crea = table.current?.state?.crea || null; const all = GTYPES.flatMap(([, l]) => l);
  const box = (attr, v, on, lab, sub = '') => `<label class="crea-opt"><input type="checkbox" ${attr}="${esc(v)}" ${on ? 'checked' : ''}><span>${esc(lab)}${sub ? ` <small>${esc(sub)}</small>` : ''}</span></label>`;
  dialog('Création des personnages', `<p class="small muted">Les joueurs qui créent un personnage dans cette table ne verront que ce qui est coché. Tu peux changer à tout moment : les personnages déjà créés ne sont pas modifiés, seulement signalés « hors liste ». Les membres de la table peuvent lire ces réglages.</p>
    <div class="field"><label for="crea-mot">Mot aux joueurs (facultatif)</label><textarea id="crea-mot" rows="3" maxlength="600" placeholder="Époque, lieu, ambiance, conseils…">${esc(crea?.mot || '')}</textarea></div>
    <div class="list-h">Types de personnages</div><div class="crea-grid">${all.map((k) => box('data-ct', k, typeOk(crea, k), R.TYPES[k].n)).join('')}</div>
    ${CREA_CAMPS.map(([camp, lab]) => `<div data-cc="${camp}"><div class="list-h">${lab} <span data-cn></span></div>
      <div class="seg"><button data-cs="tous">Tous</button><button data-cs="aucun">Aucun</button><button data-cs="base">Livre de base seulement</button></div>
      <div class="crea-grid">${R.SUPERIEURS.filter((s) => s.camp === camp).sort((a, b) => a.n.localeCompare(b.n, 'fr', { sensitivity: 'base' })).map((s) => box('data-cp', s.n, supOk(crea, s.n), s.n, s.titre + (supRapide(s) ? '' : ' · sur mesure seulement'))).join('')}</div></div>`).join('')}`,
  '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="crea-ok">Enregistrer</button>');
  const boxes = (sel, root = dlg) => [...root.querySelectorAll(sel)];
  const types = () => boxes('[data-ct]:checked').map((x) => x.dataset.ct);
  const upd = () => boxes('[data-cc]').forEach((d) => {
    d.hidden = !campDemande(types(), d.dataset.cc);
    d.querySelector('[data-cn]').textContent = `${boxes('[data-cp]:checked', d).length} / ${boxes('[data-cp]', d).length}`;
  });
  upd(); dlg.querySelector('.dlg-b').onchange = upd;
  boxes('[data-cs]').forEach((b) => { b.onclick = () => {
    boxes('[data-cp]', b.closest('[data-cc]')).forEach((x) => { x.checked = b.dataset.cs === 'tous' || (b.dataset.cs === 'base' && R.supByName(x.dataset.cp).src === 'base'); });
    upd();
  }; });
  const ok = dlg.querySelector('#crea-ok');
  ok.onclick = async () => {
    const t = types(); if (!t.length) return toast('Coche au moins un type de personnage');
    const vide = boxes('[data-cc]').find((d) => !d.hidden && !d.querySelector('[data-cp]:checked'));
    if (vide) return toast(`Coche au moins un supérieur chez les ${vide.dataset.cc === 'ange' ? 'archanges' : 'princes-démons'}`);
    const sup = boxes('[data-cp]:checked').map((x) => x.dataset.cp); const mot = dlg.querySelector('#crea-mot').value.trim();
    const r = { types: t.length === all.length ? null : t, sup: sup.length === boxes('[data-cp]').length ? null : sup, mot };
    ok.disabled = true;
    try { await table.setCrea(r.types || r.sup || r.mot ? r : null); closeDlg(); render(); toast('Règles de création enregistrées'); } catch (e) { ok.disabled = false; toast(errText(e)); }
  };
}
function supLine(c) {
  const ty = R.typeOf(c); const sup = R.supByName(c.superieur);
  return [ty.n + (ty.tierName ? ' (' + ty.tierName + ')' : ''), sup ? 'de ' + sup.n : '', ty.sup ? 'grade ' + (c.grade || 0) : ''].filter(Boolean).join(' · ');
}
function renderMJCard(x) {
  const c = x.c; const a = R.annexes(c); const ty = R.typeOf(c); const ppm = R.ppMax(c);
  const pf = c.pfCur ?? a.pf; const pp = c.ppCur ?? ppm; const malus = R.woundMalus(c);
  const open = c.blessures.filter((b) => b.ouverte);
  const pill = (lab, val, kind, key) => `<button class="pill light" data-act="mj-roll" data-id="${esc(x.id)}" data-k="${kind}" data-key="${esc(key)}">${lab} <b>${val}</b></button>`;
  return `<section class="card">
    <h2>${miniOf(c) ? crest(c, 'mj') : ''}<span data-act="mj-char" data-key="${esc(x.id)}" style="cursor:pointer;text-decoration:underline dotted">${esc(c.nom || 'Sans nom')}</span><span class="tag">${esc(x.player || '')} · ${esc(ago(x.updatedAt))}</span></h2>
    <div class="small muted" style="margin:-4px 0 8px">${esc(supLine(c))}${horsListeTag(c)}</div>
    ${mjBar(pf, a.pf, 'pf')}${ty.nopp ? '' : `<div style="margin-top:6px">${mjBar(pp, ppm)}</div>`}
    <div class="annexes">
      ${open.length ? open.map((b) => `<span class="pill" style="background:${b.g === 'BL' ? '#8a7a3a' : b.g === 'BG' ? '#b0601c' : b.g === 'BF' ? 'var(--red)' : '#000'}">${b.g}${b.note ? ' · ' + esc(b.note) : ''}</span>`).join('') + `<span class="pill light">malus <b>${malus}</b></span>` : '<span class="pill light">aucune blessure ouverte</span>'}
    </div>
    <div class="annexes">
      ${pill('Défense', L(talJ(c, 'Défense')), 'tal', 'Défense')}${pill('Pe', L(carJ(c, 'pe')), 'car', 'pe')}${pill('Vo', L(carJ(c, 'vo')), 'car', 'vo')}${pill(R.usesChance(c) ? 'Ch' : 'Foi', L(carJ(c, 'foi')), 'car', 'foi')}
      <span class="pill light">BL <b>${a.bl}</b> BG <b>${a.bg}</b> BF <b>${a.bf}</b> MS <b>${a.ms}</b></span>
    </div>
    ${c.limitations.length ? `<div class="small" style="margin-top:6px">${c.limitations.map((l) => `<span class="badge ${l.k === 'Blâme' ? 'no' : ''}">${esc(l.k)}</span> ${esc(l.txt)}`).join('<br>')}</div>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn sm pri" data-act="mj-char" data-key="${esc(x.id)}">Voir la fiche</button></div>
  </section>`;
}
const MJ_COLS = [['car', 'fo', 'Fo'], ['car', 'ag', 'Ag'], ['car', 'pe', 'Pe'], ['car', 'vo', 'Vo'], ['car', 'pr', 'Pr'], ['car', 'foi', 'Foi'],
  ['tal', 'Défense', 'Déf.'], ['tal', 'Fouille', 'Fouille'], ['tal', 'Discrétion', 'Discr.'], ['tal', 'Enquête', 'Enquête'], ['tal', 'Discussion', 'Discus.'],
  ['tal', 'Baratin', 'Baratin'], ['tal', 'Séduction', 'Séduc.'], ['tal', 'Médecine', 'Méd.'], ['tal', 'Sixième sens', '6e sens']];
function renderMJComp(list) {
  return `<section class="card"><h2>Comparatif <span class="tag">toucher une valeur pour lancer en secret</span></h2>
    <div style="overflow-x:auto"><table class="ref comp"><tr><th>Personnage</th>${MJ_COLS.map(([, , l]) => `<th>${l}</th>`).join('')}<th>PF</th><th>PP</th><th>Malus</th></tr>
    ${list.map((x) => {
      const c = x.c; const a = R.annexes(c);
      return `<tr><td><b data-act="mj-char" data-key="${esc(x.id)}" style="cursor:pointer">${esc(c.nom || '?')}</b></td>${MJ_COLS.map(([k, key]) => {
        const v = k === 'car' ? carJ(c, key) : talJ(c, key);
        return `<td><button class="cell" data-act="mj-roll" data-id="${esc(x.id)}" data-k="${k}" data-key="${esc(key)}">${L(v)}</button></td>`;
      }).join('')}<td>${c.pfCur ?? a.pf}/${a.pf}</td><td>${R.typeOf(c).nopp ? '—' : `${c.ppCur ?? R.ppMax(c)}/${R.ppMax(c)}`}</td><td>${R.woundMalus(c) || ''}</td></tr>`;
    }).join('')}</table></div>
    ${rappel('secret', `Règle du grand secret : le MJ peut lancer lui-même les tests de Perception, Fouille ou Sixième sens sans que les joueurs connaissent le résultat.`)}</section>`;
}
function renderMJFiche(x) {
  const c = x.c; const a = R.annexes(c); const ty = R.typeOf(c); const sup = R.supByName(c.superieur); const ppm = R.ppMax(c);
  const id = c.identite || {};
  const roll = (kind, key, label, val) => `<button class="pill light" data-act="mj-roll" data-id="${esc(x.id)}" data-k="${kind}" data-key="${esc(key)}">${esc(label)} <b>${val}</b></button>`;
  const talents = R.TALENTS.filter((t) => t.kind !== 'm' && t.kind !== 'lang' && (t.cat === 'p' || c.tal[t.n]));
  const av = R.paAvail(c); const adm = !!table.current?.state?.adm?.on && ADM.admType(c);
  return cols2([`
  <section class="card">
    <h2>${esc(c.nom || 'Sans nom')} <span class="tag">${esc(x.player || '')} · ${esc(ago(x.updatedAt))}</span></h2>
    <div class="small">${esc(supLine(c))}${horsListeTag(c)}${sup ? ` — <i>${esc(sup.titre)}</i>` : ''}</div>
    ${id.corps || id.metier || id.age ? `<div class="small muted" style="margin-top:4px">${esc([id.corps, id.age && id.age + ' ans', id.metier].filter(Boolean).join(' · '))}</div>` : ''}
    ${id.apparence ? `<p class="small" style="white-space:pre-line">${esc(id.apparence)}</p>` : ''}
    ${vieAnswers(c).some(([, v]) => v) ? `<div class="small" style="margin-top:6px"><b>Vie privée</b> : ${esc(vieAnswers(c).filter(([, v]) => v).map(([x, v]) => `${x.q} : ${x.opts.find((o) => o.k === v)?.t || v}`).join(' · '))}</div>` : ''}
    ${c.vie?.bg ? `<details class="small" style="margin-top:6px"><summary><b>Background</b></summary><p style="white-space:pre-line;margin:4px 0 0">${esc(c.vie.bg)}</p></details>` : ''}
    ${ty.sup ? `<div class="small" style="margin-top:6px">PA : ${adm ? (table.reg ? `<b>${ADM.paOf(table.reg, x.id, c)}</b> au registre` : 'registre en cours de chargement') : `<b>${c.pa?.total || 0}</b> gagnés, <b>${av}</b> disponibles`}${sup?.rec ? ` · Récupération : ${esc(sup.rec)}` : ''}</div>` : ''}
  </section>`, `
  <section class="card">
    <h2>Caractéristiques</h2>
    <div class="annexes">${R.CARACS.map((k) => roll('car', k.k, R.caracName(c, k.k), L(carJ(c, k.k)))).join('')}</div>
    ${mjBar(c.pfCur ?? a.pf, a.pf, 'pf')}${ty.nopp ? '' : `<div style="margin-top:6px">${mjBar(c.ppCur ?? ppm, ppm)}</div>`}
    <div class="seuils" style="margin-top:8px"><div>BL<b>${a.bl}</b></div><div>BG<b>${a.bg}</b></div><div>BF<b>${a.bf}</b></div><div>MS<b>${a.ms}</b></div></div>
    <h3>Blessures</h3>
    ${c.blessures.map((b) => `<div class="wound"><span class="g ${b.g}">${b.g}</span><div class="tn">${R.BLESSURES[b.g].n} ${b.note ? '<small class="muted">' + esc(b.note) + '</small>' : ''}<br><small class="muted">${b.ouverte ? 'Ouverte' : 'Refermée'}</small></div></div>`).join('') || '<div class="empty">Aucune</div>'}
  </section>`, `
  <section class="card">
    <h2>Talents <span class="tag">toucher pour lancer</span></h2>
    <div class="cols2">${talents.map((t) => {
      const T = c.tal[t.n] || {};
      return `<div class="trow click" data-act="mj-roll" data-id="${esc(x.id)}" data-k="tal" data-key="${esc(t.n)}"><div class="tn">${esc(t.n)}${T.spe ? ` <span class="spe">${esc(T.spe)} ${L(speJ(c, t.n))}</span>` : ''}</div><div class="tl ${+T.r ? '' : 'base'}">${L(talJ(c, t.n))}</div></div>`;
    }).join('')}
    ${c.multi.map((m) => `<div class="trow"><div class="tn">${esc(m.t)} <span class="spe">${esc(m.label)}</span></div><div class="tl">${L(2 + (+m.r || 0))}</div></div>`).join('')}</div>
    ${c.langues.length ? `<div class="small" style="margin-top:6px">Langues : ${esc(c.langues.join(', '))}</div>` : ''}
  </section>`, `
  <section class="card">
    <h2>Pouvoirs</h2>
    ${c.pouvoirs.map((p, i) => {
      const d = R.powerDef(p.n) || {}; const par = d.parent ? R.powerDef(d.parent) : null; const k = 'mj' + x.id + i;
      return `<div class="pow"><div class="ph"><div class="pn">${esc(p.n)}</div><div class="pl">${p.r ? L(p.r) : '—'}</div></div>
        <div class="meta">${d.nat ? `<span class="badge ${d.nat}">${d.nat}</span>` : ''}${esc(d.act || par?.act || '')}${d.q && d.q !== '—' ? ' · ' + esc(d.q) : ''}</div>
        ${powSum(d, par)}
        <div class="row" style="margin-top:6px">${p.r ? `<button class="btn sm" data-act="mj-roll" data-id="${esc(x.id)}" data-k="pow" data-key="${i}">Test de pouvoir</button>` : ''}<button class="btn sm ghost" data-act="toggle" data-key="${k}">${ui.open[k] ? 'Masquer' : 'Description'}</button></div>
        ${ui.open[k] ? `<div class="desc">${esc(d.d || par?.d || '')}</div>` : ''}</div>`;
    }).join('') || '<div class="empty">Aucun</div>'}
    ${sup?.dom ? `<div class="small" style="margin-top:6px">Pouvoirs de grade : ${esc(sup.dom.split(',').map((dm) => { const n = dm.trim().replace('*', ''); return n + ' ' + (+c.gradeDom?.[n] || 0); }).join(', '))}</div>` : ''}
  </section>`, `
  <section class="card">
    <h2>Combat</h2>
    ${roll('tal', 'Défense', 'Défense', L(talJ(c, 'Défense')))}
    ${fxLine(activeFx(c).map((f) => `${esc(f.n)} : ${esc(fxText(f))}`))}
    ${naturels(c).map((w) => `<div class="trow"><div class="tn"><b>${esc(w.n)}</b><br><small>préc. ${sgn(w.prec)} · puiss. ${sgn(w.puis)}${w.q ? ' · ' + esc(w.q) : ''}</small></div>
      <button class="btn sm pri" data-act="mj-attack" data-id="${esc(x.id)}" data-v="${esc(w.n)}">Attaquer</button></div>`).join('')}
    ${c.armes.map((w, i) => isBare(w) ? '' : `<div class="trow"><div class="tn"><b>${esc(w.n)}</b><br><small>${esc(w.talent)}${w.spe ? ' (' + esc(w.spe) + ')' : ''} ${L(weaponLevel(c, w))} · préc. ${sgn(+w.prec || 0)} · puiss. ${sgn(+w.puis || 0)}</small></div>
      <button class="btn sm pri" data-act="mj-attack" data-id="${esc(x.id)}" data-key="${i}">Attaquer</button></div>`).join('') || '<div class="empty">Aucune arme</div>'}
    <button class="tiroir" data-act="toggle" data-key="nuesMJ" aria-expanded="${!!ui.open.nuesMJ}"><b>Corps à corps</b> <small>coups, morsure, lutte… · ${L(talJ(c, 'Corps à corps'))}</small><i class="rt-chev ${ui.open.nuesMJ ? 'open' : ''}">⌄</i></button>
    ${ui.open.nuesMJ ? bareFor(c).map(bareWeapon).map((w) => `<div class="trow"><div class="tn"><b>${esc(w.n)}</b><br><small>préc. ${sgn(w.prec)} · puiss. ${sgn(w.puis)}${w.q ? ' · ' + esc(w.q) : ''}</small></div>
      <button class="btn sm pri" data-act="mj-attack" data-id="${esc(x.id)}" data-v="${esc(w.n)}">Attaquer</button></div>`).join('') : ''}
    ${c.armures.length ? `<div class="small" style="margin-top:6px">Protections : ${esc(c.armures.map((p) => `${p.n} ${p.p}${p.portee === false ? ' (rangée)' : ''}`).join(', '))}</div>` : ''}
  </section>`, `
  ${renderServants(c, x.id)}${c.limitations.length || c.possessions || c.notes || c.magie?.length ? `<section class="card"><h2>Dossier</h2>
    ${c.limitations.map((l) => `<div><span class="badge ${l.k === 'Blâme' ? 'no' : ''}">${esc(l.k)}</span> ${esc(l.txt)}</div>`).join('')}
    ${c.magie?.length ? `<h3>Objets magiques</h3><p class="small">${c.magie.map((o) => `${esc(o.n)}${o.rel === 'perle' ? ` (${o.pp} PP)` : ''}${o.porte ? ' · porté' : ''}`).join('<br>')}</p>` : ''}
    ${c.possessions ? `<h3>Possessions</h3><p class="small" style="white-space:pre-line">${esc(c.possessions)}</p>` : ''}
    ${c.notes ? `<h3>Notes du joueur</h3><p class="small" style="white-space:pre-line">${esc(c.notes)}</p>` : ''}</section>` : ''}`, `
  <section class="card">
    <h2>Mes notes de MJ <span class="tag">gardées sur cet appareil</span></h2>
    <div class="field"><textarea id="mj-note" data-key="${esc(x.id)}" placeholder="Secrets, plans, rancunes du supérieur…">${esc(table.note(x.id))}</textarea></div>
    <div class="row end" style="margin-top:8px"><button class="btn sm danger" data-act="mj-kick" data-key="${esc(x.id)}">Retirer de la table</button></div>
  </section>`], [3, 4, 5, 6]);
}
// ================= Scénarios : préparation des scènes et des combats =================
const lvlOpts = (max = 16) => Array.from({ length: max + 1 }, (_, r) => [r, L(r)]);
const GCOL = { BL: '#8a7a3a', BG: '#b0601c', BF: 'var(--red)', MS: '#000' };
// Défilement vers une scène : la page peut être redessinée juste après (table chargée, journal reçu),
// ce qui déplace la scène ; on la garde donc en vue pendant 2 s, sauf si le MJ fait défiler lui-même.
let scenePin = null;
function scrollToScene(id) {
  scenePin = { id, until: Date.now() + 2000 };
  requestAnimationFrame(() => document.getElementById('scene-' + id)?.scrollIntoView({ block: 'start' }));
}
function keepScenePinned() {
  if (!scenePin) return;
  if (Date.now() > scenePin.until) { scenePin = null; return; }
  const el = document.getElementById('scene-' + scenePin.id);
  if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
}
['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, () => { scenePin = null; }, { passive: true }));
function curScene(s, id) { return s?.scenes.find((x) => x.id === id) || null; }
function scenAlerts(npcs) {
  const st = npcs.map((n) => [n, npcStats(n)]);
  const esq = st.filter(([, x]) => x.esquive).map(([n]) => n.nom); const vol = st.filter(([, x]) => x.volonte).map(([n]) => n.nom);
  return (esq.length ? `<div class="alert">⚠ Prévenir les joueurs avant leurs <b>attaques physiques</b> (Esquive acrobatique) : ${esc(esq.join(', '))}</div>` : '')
    + (vol.length ? `<div class="alert">⚠ Prévenir les joueurs avant leurs <b>attaques mentales</b> (Volonté supra-normale) : ${esc(vol.join(', '))}</div>` : '');
}
// PNJ en cours d'édition : type du bestiaire ou PNJ d'une scène
function npcTarget(s) {
  const e = ui.npcEdit; if (!e) return null;
  if (e.type) return scen.getType(e.type);
  return curScene(s, e.scene)?.npcs.find((x) => x.id === e.npc) || null;
}
const npcSummary = (n) => { const st = npcStats(n); const w = n.armes[0]; return `${w ? `Att. ${L(w.att)} (${w.n}) · ` : ''}Déf. ${L(n.def)} · Vo ${L(n.car.vo)} · PF ${st.pf} · ${st.bl}/${st.bg}/${st.bf}/${st.ms}${st.pp ? ` · ${st.pp} PP` : ''}`; };
// ---- Progression : s.cur = scène en cours, sc.done = scène jouée ----
const curIdx = (s) => s.scenes.findIndex((x) => x.id === s.cur);
const isFini = (s) => !s.impro && s.scenes.length > 0 && curIdx(s) < 0 && (s.fini || s.scenes.every((x) => x.done));
function scenProgress(s) {
  const i = curIdx(s); const played = s.scenes.filter((x) => x.done).length;
  if (i >= 0) return `scène ${i + 1}/${s.scenes.length} en cours`;
  if (isFini(s)) return 'terminé';
  return played ? `${played}/${s.scenes.length} scène(s) jouée(s)` : 'pas commencé';
}
// ---- Ordre des scènes : les joueurs sont libres ----
// Une scène commencée se place juste après les scènes jouées : le haut de la liste devient l'historique
// de la partie (dans l'ordre réellement joué), la suite reste les scènes à jouer, dans n'importe quel ordre.
function placeAfterPlayed(s, sc) {
  s.scenes = s.scenes.filter((x) => x !== sc);
  let at = 0; s.scenes.forEach((x, j) => { if (x.done) at = j + 1; });
  s.scenes.splice(at, 0, sc);
}
// Quitter la scène en cours pour une autre : terminée (historique) ou à reprendre plus tard ?
function askPrevDone(prev) {
  return new Promise((resolve) => {
    dialog('Changer de scène', `<p style="margin-top:0">La scène « <b>${esc(prev.nom)}</b> » est-elle terminée ?</p>
      <p class="small muted" style="margin-bottom:0"><b>Terminée</b> : elle passe dans l'historique de la partie (repliée).<br><b>Pas terminée</b> : elle reste à jouer, juste après la nouvelle scène.</p>`,
    '<button class="btn" data-dact="close">Annuler</button><button class="btn" id="pv-no">Pas terminée</button><button class="btn pri" id="pv-yes">Terminée</button>');
    dlg.querySelector('#pv-yes').onclick = () => { closeDlg(); resolve(true); };
    dlg.querySelector('#pv-no').onclick = () => { closeDlg(); resolve(false); };
    onRealClose(() => resolve(null));
  });
}
// La scène id devient la scène en cours ; renvoie false si le MJ annule
async function beginScene(s, id, { ask: askPrev = true } = {}) {
  const sc = curScene(s, id); if (!sc) return false;
  const prev = s.cur && s.cur !== id ? curScene(s, s.cur) : null;
  if (prev && !prev.done && askPrev) {
    const fin = await askPrevDone(prev);
    if (fin === null) return false;
    prev.done = fin;
    if (fin) await maybeLogScene(s, prev);
    if (fin) delete ui.open['scn' + prev.id]; // scène terminée : formulaire refermé, elle se replie
  }
  s.fini = false;
  if (sc.done) sc.done = false; // rejouer une scène déjà jouée : elle garde sa place dans l'historique
  else placeAfterPlayed(s, sc);
  s.cur = id;
  return true;
}
const nextScene = (s, i) => s.scenes.slice(i + 1).find((x) => !x.done) || null;
function renderProgress(s) {
  const i = curIdx(s); const sc = s.scenes[i];
  if (!s.scenes.length || s.impro) return '';
  if (!sc) {
    const fini = isFini(s); const played = s.scenes.filter((x) => x.done).length;
    return `<section class="card prog${fini ? ' fini' : ''}"><div class="row"><div style="flex:1;min-width:0"><b>${fini ? 'Scénario terminé' : 'Pas encore commencé'}</b><div class="small muted">${fini ? (played === s.scenes.length ? 'Toutes les scènes ont été jouées.' : `Terminé avant la fin : ${played}/${s.scenes.length} scène(s) jouée(s).`) : 'Marque la scène que vous jouez pour la retrouver à chaque ouverture.'}</div></div>
      <button class="btn sm" data-act="sc-impro">${icon('plus')} Scène imprévue</button>
      ${fini ? `<button class="btn sm" data-act="sc-reset">Rejouer</button>` : `<button class="btn sm pri" data-act="sc-cur" data-key="${esc((s.scenes.find((x) => !x.done) || s.scenes[0]).id)}">Commencer</button>`}</div></section>`;
  }
  const next = nextScene(s, i);
  return `<section class="card prog on"><div class="row"><div style="flex:1;min-width:0"><div class="small muted">Scène en cours · ${i + 1}/${s.scenes.length}</div><b class="click" data-act="sc-goto" data-key="${esc(sc.id)}">${esc(sc.nom)}</b>${sc.lieu ? `<div class="small muted">${esc(sc.lieu)}</div>` : ''}</div>
    <button class="btn sm ghost" data-act="sc-goto" data-key="${esc(sc.id)}">Voir</button>
    <button class="btn sm pri" data-act="sc-next">${next ? 'Scène suivante' : 'Fin du scénario'}</button></div>
    <div class="row" style="margin-top:4px"><div class="small muted" style="flex:1">${next ? `Ensuite : ${esc(next.nom)}` : 'Dernière scène'}</div>
      <button class="btn sm" data-act="sc-impro">${icon('plus')} Scène imprévue</button>
      ${next ? '<button class="btn sm ghost" data-act="sc-finish">Terminer le scénario</button>' : ''}</div></section>`;
}
function renderScen(s) {
  if (ui.npcEdit?.type) { const t = scen.getType(ui.npcEdit.type); if (t) return renderNpcEdit(s, null, t); ui.npcEdit = null; }
  if (!s) return renderScenList();
  const sc = ui.npcEdit && curScene(s, ui.npcEdit.scene);
  const n = sc && sc.npcs.find((x) => x.id === ui.npcEdit.npc);
  if (n) return renderNpcEdit(s, sc, n);
  const nbPnj = s.scenes.reduce((t, x) => t + x.npcs.reduce((u, y) => u + (+y.qty || 1), 0), 0);
  const synK = 'syn' + s.id; const synEdit = ui.open[synK] || !(s.resume || s.notes);
  return `<section class="card dark">
      <div class="row"><button class="btn sm ghost" data-act="sc-back">Scénarios</button><span class="spacer"></span>
        <button class="btn sm" data-act="sc-export">Exporter</button><button class="btn sm" data-act="sc-tab-add">Table aléatoire</button><button class="btn sm" data-act="sc-dup">Dupliquer</button><button class="btn sm danger" data-act="sc-del">Supprimer</button></div>
      <div class="small muted d" style="margin-top:6px">${s.scenes.length} scène(s) · ${nbPnj} PNJ · modifié ${esc(ago(s.updatedAt))}</div>
    </section>
    <div class="scn"><div class="mj-a">
    <section class="card" data-scform>
      <h2>Synopsis</h2>
      ${synEdit ? `<div class="grid">${F.text('', 'Titre du scénario', s.nom, '', 'data-sf="nom"')}
        <div class="field"><label>Résumé (ce que les joueurs vont vivre)</label><textarea data-sf="resume" placeholder="Accroche, enjeux, mission confiée par le supérieur…">${esc(s.resume)}</textarea></div>
        <div class="field"><label>Secrets du MJ</label><textarea data-sf="notes" placeholder="Ce qui se passe vraiment, PNJ importants, fils à tirer…">${esc(s.notes)}</textarea></div></div>
        ${ui.open[synK] ? `<div class="row" style="margin-top:8px"><span class="spacer"></span><button class="btn sm pri" data-act="toggle" data-key="${synK}">Terminé</button></div>` : ''}`
      : `<h3 style="margin-top:0">${esc(s.nom)}</h3>
        ${s.resume ? `<div class="small"><b>Résumé</b>${md(s.resume)}</div>` : ''}
        ${s.notes ? `<details class="small" open><summary><b>Secrets du MJ</b></summary>${md(s.notes)}</details>` : ''}
        <div class="row" style="margin-top:8px"><span class="spacer"></span><button class="btn sm ghost" data-act="toggle" data-key="${synK}">${icon('edit')} Modifier</button></div>`}
    </section>
    ${renderProgress(s)}
    ${renderScenTables(s)}
    ${renderScenMemo(s)}
    </div><div class="mj-b">
    ${s.scenes.map((sc, i) => `${sc.done ? '' : `<div class="sc-ins"><button data-act="sc-scene-ins" data-i="${i}" title="Insérer une scène à cet endroit">＋ Insérer une scène ici</button></div>`}${renderSceneCard(s, sc, i)}`).join('')}
    <div class="row" style="justify-content:center;margin-bottom:12px"><button class="btn pri" data-act="sc-scene-add">${icon('plus')} Ajouter une scène</button></div>
    </div></div>`;
}
function renderScenList() {
  const camp = tableCamp(); const all = scen.all();
  const other = camp ? all.filter((s) => scenCamp(s) && scenCamp(s) !== camp) : [];
  const list = all.filter((s) => !other.includes(s));
  const row = (s) => {
      const fights = s.scenes.filter((x) => x.npcs.length).length; const running = s.scenes.filter((x) => x.live).length;
      return `<div class="trow click" data-act="sc-open" data-key="${esc(s.id)}"><div class="tn"><b>${scenCamp(s) ? campIco(scenCamp(s)) + ' ' : ''}${esc(s.nom)}</b>${isFini(s) ? ' <span class="badge ok">Terminé</span>' : curIdx(s) >= 0 ? ' <span class="badge cur">En cours</span>' : ''}<br><small>${s.scenes.length} scène(s) · ${s.impro ? '' : esc(scenProgress(s)) + ' · '}${fights} combat(s) préparé(s)${running ? ` · <b style="color:var(--red)">${running} en cours</b>` : ''} · ${esc(ago(s.updatedAt))}</small></div><div class="tl">›</div></div>`;
  };
  return `<section class="card">
    <h2>Mes scénarios <span class="tag">gardés sur cet appareil</span></h2>
    ${campBar()}
    ${list.length ? `<div class="lst">${list.map(row).join('')}</div>` : '<div class="empty">Aucun scénario pour l\'instant</div>'}
    ${other.length ? `<button class="btn sm ghost" data-act="toggle" data-key="scOther" style="margin-top:6px">${ui.open.scOther ? 'Masquer' : 'Voir'} les scénarios d’un autre camp (${other.length})</button>${ui.open.scOther ? `<div class="lst">${other.map(row).join('')}</div>` : ''}` : ''}
    <h3>Nouveau scénario</h3>
    <div class="row"><input class="inp" id="sc-name" placeholder="Titre du scénario" style="flex:1;min-width:160px"><button class="btn pri" data-act="sc-create">${icon('plus')} Créer</button></div>
    <div class="row" style="margin-top:8px"><button class="btn sm pri" data-act="sc-library">${icon('book')} Scénarios des livres (${SCENARIOS_LIVRES.length})</button><button class="btn sm" data-act="sc-import">Importer un scénario (fichier)</button></div>
    ${rappel('scen', `<p>Découpe ton scénario en scènes et prépare à l'avance les adversaires de chaque combat : attaque, défense, Volonté, Foi, seuils de blessure, PF, PP, pouvoirs. Le jour de la partie, « Lancer le combat » crée une fiche de suivi par adversaire (PF, PP, blessures et malus) avec les jets d'attaque et de défense à portée de main.</p><p>Les types d'ennemis réutilisables sont rangés dans <b data-act="mj-sec" data-v="outils" style="cursor:pointer;text-decoration:underline">Outils › Bestiaire</b>.</p>`, 'Aide')}
  </section>`;
}
function renderBestiaire() {
  const types = scen.types();
  return `<section class="card">
    <h2>Bestiaire <span class="tag">types d'ennemis réutilisables</span></h2>
    ${types.length ? `<div class="lst">${types.map((t) => `<div class="trow click" data-act="sc-type-edit" data-key="${esc(t.id)}"><div class="tn"><b>${esc(t.nom)}</b>${t.source ? ` <small>· ${esc(t.source)}</small>` : ''}<br><small>${esc(npcSummary(t))}</small></div><div class="tl">›</div></div>`).join('')}</div>` : '<div class="empty">Aucun type d\'ennemi pour l\'instant</div>'}
    <div class="row" style="margin-top:8px"><button class="btn sm pri" data-act="sc-type-new">${icon('plus')} Nouveau type</button><button class="btn sm" data-act="sc-type-book">${icon('book')} Bestiaire des livres (${BOOK.length})</button><button class="btn sm" data-act="sc-type-quick">PNJ rapide</button><button class="btn sm" data-act="sc-type-char">Depuis un personnage</button>
      <span class="spacer"></span><button class="btn sm" data-act="sc-type-import">Importer un bestiaire</button>${types.length ? '<button class="btn sm" data-act="sc-type-export">Exporter le bestiaire</button>' : ''}</div>
    ${rappel('best', `Prépare une fois un type d'ennemi (sbire de la Mafia, démon de Baal, soldat de Dieu…), puis ajoute-le à n'importe quelle scène en choisissant combien il en faut : bouton « Depuis le bestiaire » d'une scène, ou « Renfort » pendant un combat.`, 'Aide')}
  </section>`;
}
// Choix d'un type : bestiaire personnel puis fiches des livres pas encore copiées
function typeItems(exclude = () => false) {
  const mine = scen.types().filter((t) => !exclude(t)).map((t) => ({ t, label: t.nom, sub: [t.source, npcSummary(t)].filter(Boolean).join(' · ') }));
  const book = BOOK.filter((t) => !scen.getType(t.id) && !exclude(t)).map((t) => ({ t, book: true, label: t.nom, sub: `📖 ${t.book}${t.source ? ' · ' + t.source : ''} · ${npcSummary(t)}` }));
  return [...mine, ...book];
}
// Bibliothèque des scénarios des livres : classée par livre, chargée à la demande depuis scenarios/
function libraryDialog(go) {
  let q = ''; let all = false;
  const draw = () => {
    const camp = all ? '' : tableCamp();
    const list = SCENARIOS_LIVRES.filter((x) => (!camp || libCamp(x) === camp) && (!q || norm(`${x.nom} ${x.livre} ${x.camp} ${x.resume}`).includes(norm(q))));
    const livres = [...new Set(list.map((x) => x.livre))];
    dialog('Scénarios des livres', `<input class="inp" id="lib-q" placeholder="Rechercher (titre, livre, INS, MV…)" value="${esc(q)}" style="margin-bottom:8px">
      <p class="small muted" style="margin-top:0">Scènes, PNJ chiffrés, choix possibles et récompenses, résumés pour le MJ. Les PNJ restent dans le scénario ; « Enregistrer dans le bestiaire » sur une fiche pour la réutiliser ailleurs.</p>
      ${tableCamp() ? `<div class="row small" style="margin:0 0 6px"><span class="muted" style="flex:1">${all ? 'Tous les camps' : `Camp de la table : ${campIco(tableCamp())} <b>${esc(campLabel(tableCamp()))}</b>`}</span><button class="btn sm ghost" id="lib-all">${all ? 'Seulement ce camp' : 'Voir tout'}</button></div>` : ''}
      ${livres.map((l) => `<h3>${esc(l)}</h3>${list.filter((x) => x.livre === l).map((x) => {
        const had = scen.all().some((s) => s.livre === x.file);
        return `<button class="choice" data-lib="${esc(x.file)}"><span><b>${had ? '✓ ' : ''}${campIco(libCamp(x))} ${esc(x.nom.replace(/^[^–]*– /, ''))}</b><small>${esc([x.camp, `${x.scenes} scènes`, `${x.pnj} PNJ`, `${x.combats} combat(s)`, `${x.choix} choix`].filter(Boolean).join(' · '))}</small><small>${esc(x.resume.length > 220 ? x.resume.slice(0, 220) + '…' : x.resume)}</small></span></button>`;
      }).join('')}`).join('') || '<div class="empty">Rien</div>'}`);
    const la = dlg.querySelector('#lib-all'); if (la) la.onclick = () => { all = !all; draw(); };
    const inp = dlg.querySelector('#lib-q');
    inp.oninput = () => { q = inp.value; const pos = inp.selectionStart; draw(); const n = dlg.querySelector('#lib-q'); n.focus(); n.setSelectionRange(pos, pos); };
    dlg.onclick = async (e) => {
      if (e.target.closest('[data-dact="close"]')) return closeDlg();
      const b = e.target.closest('[data-lib]'); if (!b) return;
      const x = SCENARIOS_LIVRES.find((y) => y.file === b.dataset.lib);
      closeDlg();
      const had = scen.all().find((s) => s.livre === x.file);
      if (had && !(await confirmDlg('Déjà ajouté', `« ${esc(x.nom)} » est déjà dans tes scénarios. En ajouter une seconde copie ?`))) return go(had.id);
      try {
        const res = await fetch(`scenarios/${x.file}.json`);
        if (!res.ok) throw new Error(`fichier introuvable (${res.status})`);
        const r = scen.importScenarios(await res.text(), { types: false, livre: x.file });
        toast(`${x.nom} ajouté${r.memo ? ` (${r.memo} fil(s) de campagne)` : ''}`);
        go(r.ids[0]);
      } catch (err) { toast(`Impossible de charger le scénario : ${err.message}${navigator.onLine ? '' : ' (hors connexion : ouvre-le une fois en ligne)'}`); }
    };
  };
  draw();
}
// Choisit un fichier JSON et le passe à fn (qui renvoie le message de confirmation)
function pickJSON(fn) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => { try { toast(fn(await inp.files[0].text())); render(); } catch (e) { toast(e instanceof SyntaxError ? 'Fichier illisible' : 'Import impossible : ' + e.message); } };
  inp.click();
}
// PNJ rapide : ange ou démon de l'écran du maître (supérieur + PP, tables d'évolution),
// ou profil type des livres pour la troisième Force, les humains et les créatures
const QK_KINDS = [
  ['ange', 'Ange'], ['demon', 'Démon'], ['psi', 'Psionique'], ['paien', 'Héros païen'],
  ['humain', 'Humain', ['humain', 'serviteur', 'soldat']], ['creature', 'Créature', ['monstre', 'fee', 'mortvivant', 'familier', 'combat']],
];
// psionique / païen : profils « livre-psi-<groupe>-<PP> » regroupés par conpsi ou panthéon
function qkGroups(kind) {
  const g = new Map();
  for (const t of BOOK) {
    const m = t.id.startsWith(`livre-${kind}-`) && t.id.slice(kind.length + 7).match(/^(.+)-(\d+)$/); if (!m) continue;
    if (!g.has(m[1])) g.set(m[1], { lab: t.nom.replace(/^(Psionique|Héros païen)\s+/, '').replace(/\s*\(\d+ PP\)$/, ''), pp: [] });
    g.get(m[1]).pp.push([+m[2], t]);
  }
  return [...g.values()];
}
const qkCopy = (t) => ({ ...JSON.parse(JSON.stringify(t)), id: newNpc().id });
function askQuickNpc() {
  return new Promise((resolve) => {
    const help = {
      ange: 'Profils du livret de l’écran du maître : un ange type par supérieur, de 10 PP (grade 0) à 40 PP (grade 3).',
      demon: 'Profils du livret de l’écran du maître : un démon type par prince, de 10 PP (grade 0) à 40 PP (grade 3).',
      psi: 'Psionique type de chaque conpsi (Les Petites Apocalypses, p. 128), débutant ou confirmé.',
      paien: 'Héros païen type de chaque panthéon (Les Petites Apocalypses, p. 128), débutant ou confirmé.',
      humain: 'Humains types des livres : serviteurs, soldats, bandes, mortels ordinaires.',
      creature: 'Créatures des livres : monstres, fées, morts-vivants, familiers.',
    };
    dialog('PNJ rapide', `<p class="small muted" id="qk-help" style="margin-top:0"></p>
      <div class="field"><label>Type</label><select id="qk-kind">${QK_KINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
      <div class="field"><label id="qk-l1">Supérieur</label><select id="qk-a"></select></div>
      <div class="field" id="qk-f2"><label>Puissance</label><select id="qk-b"></select></div>`,
    `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="qk-ok">Créer</button>`);
    const $ = (id) => dlg.querySelector(id);
    const kind = $('#qk-kind'); const a = $('#qk-a'); const b = $('#qk-b');
    const fill = () => {
      const k = kind.value; const def = QK_KINDS.find((x) => x[0] === k);
      $('#qk-help').textContent = help[k];
      if (k === 'ange' || k === 'demon') {
        $('#qk-l1').textContent = k === 'ange' ? 'Supérieur' : 'Prince';
        a.innerHTML = QUICK[k].map((p) => `<option>${esc(p[0])}</option>`).join('');
        b.innerHTML = QUICK_PP.map((p) => `<option value="${p}">${p} PP</option>`).join('');
        $('#qk-f2').hidden = false;
      } else if (k === 'psi' || k === 'paien') {
        const gs = qkGroups(k);
        $('#qk-l1').textContent = k === 'psi' ? 'Conpsi' : 'Panthéon';
        a.innerHTML = gs.map((g, i) => `<option value="${i}">${esc(g.lab)}</option>`).join('');
        const pp = () => { b.innerHTML = gs[+a.value].pp.map(([n], i) => `<option value="${i}">${n} PP${i ? ' (confirmé)' : ''}</option>`).join(''); };
        a.onchange = pp; pp();
        $('#qk-f2').hidden = false;
        return;
      } else {
        $('#qk-l1').textContent = 'Profil';
        const list = BOOK.filter((t) => def[2].includes(t.type)); // ordre de parution des livres
        const dup = (t) => list.filter((x) => x.nom === t.nom).length > 1; // même nom : on précise le livre
        a.innerHTML = list.map((t) => `<option value="${esc(t.id)}">${esc(t.nom)}${dup(t) ? ` (${esc(String(t.book).split(',')[0])})` : ''}</option>`).join('');
        $('#qk-f2').hidden = true;
      }
      a.onchange = null;
    };
    kind.onchange = fill; fill();
    $('#qk-ok').onclick = () => {
      const k = kind.value; let r = null;
      if (k === 'ange' || k === 'demon') r = quickNpc(k, a.value, +b.value);
      else if (k === 'psi' || k === 'paien') r = qkCopy(qkGroups(k)[+a.value].pp[+b.value][1]);
      else { const t = BOOK.find((x) => x.id === a.value); r = t && qkCopy(t); }
      closeDlg(); resolve(r);
    };
    onRealClose(() => resolve(null));
  });
}
// Demande un nombre d'exemplaires
async function askQty(nom, def = 1) {
  const v = await ask(nom, 'Combien ?', String(def));
  if (v === null) return 0;
  const q = Math.floor(+v);
  if (!(q >= 1)) { toast('Nombre invalide'); return 0; }
  return Math.min(q, 50);
}
// ---- Scènes ↔ journal de campagne de la table ouverte ----
// Liens rangés dans le scénario (sur l'appareil du MJ), par table : scène.jl[table] = id du lieu,
// PNJ de scène.jn[table] = id du PNJ du journal. Rien n'est envoyé aux joueurs tant que le MJ ne révèle pas.
const jTid = () => (store.configured && ui.screen === 'mj' ? table.openId : null);
const scLieu = (sc) => { const t = jTid(); const id = t && sc.jl?.[t]; return (id && J()?.lieux.find((l) => l.id === id)) || null; };
const scNpcJ = (n) => { const t = jTid(); const id = t && n.jn?.[t]; return (id && J()?.npcs.find((x) => x.id === id)) || null; };
const lastSession = () => [...(J()?.journal || [])].sort((a, b) => b.n - a.n)[0] || null;
// Bloc « Journal de la table » d'une scène : lieu relié, PNJ révélés ou à révéler, ce que savent les joueurs
function sceneJournal(s, sc) {
  const t = jTid(); if (!t) return '';
  const j = J();
  if (!j) return `<div class="sc-jr small muted">📖 Chargement du journal de la table…</div>`;
  const at = `data-scene="${esc(sc.id)}"`;
  const l = scLieu(sc);
  const lieu = l ? `<span class="jr-link"><button data-act="sc-jl-open" ${at}>${placeKind(l)[1]} ${esc(l.name)}</button><button class="x" data-act="sc-jl-unlink" ${at} title="Délier (le lieu reste dans le journal)">×</button></span>`
    : `<button class="btn sm ghost" data-act="sc-jl-link" ${at}>📍 Relier le lieu</button>`;
  const npcs = sc.npcs.map((n) => {
    const jn = scNpcJ(n);
    return jn ? `<span class="jr-link att-${jn.attitude || 'inconnu'}"><button data-act="sc-jn-open" ${at} data-key="${esc(n.id)}" title="${esc(n.nom)} : fiche du journal">${npcFace(jn, 'mini')}${npcName(jn)}</button><button class="x" data-act="sc-jn-unlink" ${at} data-key="${esc(n.id)}" title="Délier (la fiche reste dans le journal)">×</button></span>`
      : `<button class="btn sm ghost" data-act="sc-jn-link" ${at} data-key="${esc(n.id)}" title="Révéler aux joueurs ou relier à une fiche existante">👁 ${esc(n.nom)}</button>`;
  }).join('');
  const lines = [l ? secretLines('l', l.id) : '', ...sc.npcs.map((n) => scNpcJ(n)).filter(Boolean).map((jn) => { const x = secretLines('n', jn.id); return x ? `<div class="sc-jr-who">${npcName(jn)}</div>${x}` : ''; })].join('');
  return `<div class="sc-jr">
    <div class="sc-jr-h">📖 Journal de la table</div>
    <div class="jr-chips"><small class="muted">Lieu :</small>${lieu}</div>
    ${sc.npcs.length ? `<div class="jr-chips"><small class="muted">PNJ :</small>${npcs}</div>` : ''}
    ${l?.notes ? `<p class="small jr-notes" style="margin:2px 0">${esc(l.notes)}</p>` : ''}
    ${lines}
  </div>`;
}
// Relier un PNJ de scène : révéler aux joueurs (nouvelle fiche du journal) ou choisir une fiche existante
function sceneNpcLink(s, sc, n) {
  const j = J(); if (!j) return toast('Journal de la table en cours de chargement…');
  const link = (id) => { (n.jn ||= {})[jTid()] = id; scen.save(s); render(); };
  const items = [{ reveal: true, label: `👁 Révéler aux joueurs`, sub: `Crée la fiche « ${n.nom} » dans le journal partagé${lastSession() ? ` (session ${lastSession().n})` : ''} : nom seulement, ni caractéristiques ni notes du scénario` },
    ...[...j.npcs].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((x) => ({ x, label: `${x.dead ? '💀 ' : ''}${x.name}`, sub: `Relier à cette fiche du journal${x.role ? ' · ' + x.role : ''}` }))];
  chooseList(`${n.nom} et le journal`, items, async (it) => {
    if (!it.reveal) return link(it.x.id);
    const name = (await ask('Révéler aux joueurs', 'Nom sous lequel les joueurs le connaissent', n.nom))?.trim();
    if (!name) return;
    const id = jUid(); const ses = lastSession();
    if (!jApply({ t: 'j:npcAdd', npc: { id, name, role: '', nature: 'inconnu', place: '', attitude: 'inconnu', notes: '' }, sid: ses?.id || null }, false)) return;
    const real = J().npcs.find((x) => x.id === id) || J().npcs.find((x) => norm(x.name) === norm(name));
    toast(`${name} ajouté au journal de la table${ses ? ` (session ${ses.n})` : ''}`);
    link(real?.id || id);
  });
}
function sceneLieuLink(s, sc) {
  const j = J(); if (!j) return toast('Journal de la table en cours de chargement…');
  const link = (id) => { (sc.jl ||= {})[jTid()] = id; scen.save(s); render(); };
  const items = [{ create: true, label: '＋ Nouveau lieu dans le journal', sub: `Visible des joueurs${sc.lieu ? ` · « ${sc.lieu} »` : ''}` },
    ...[...j.lieux].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((l) => ({ l, label: `${placeKind(l)[1]} ${l.name}`, sub: l.where || placeKind(l)[0] }))];
  chooseList(`Lieu de « ${sc.nom} »`, items, async (it) => {
    if (!it.create) return link(it.l.id);
    const name = (await ask('Nouveau lieu (visible des joueurs)', 'Nom du lieu', sc.lieu || ''))?.trim();
    if (!name) return;
    const id = jUid();
    if (!jApply({ t: 'j:placeAdd', place: { id, name, kind: 'autre', where: '', notes: '', npcIds: [] } }, false)) return;
    const real = J().lieux.find((x) => x.id === id) || J().lieux.find((x) => norm(x.name) === norm(name));
    toast(`${name} ajouté au journal de la table`);
    link(real?.id || id);
  });
}
// ---- Scène jouée inscrite dans la session du journal de la table ----
// Le MJ coche ce qui part dans le journal partagé (lieu, PNJ, une ligne de résumé) ; rien n'est recopié tout seul
// (le nom et les notes d'une scène peuvent contenir des secrets). La scène retient sa session : sc.played[table].
const playedIn = (sc) => { const t = jTid(); return (t && sc.played?.[t]) || null; };
const playedTag = (sc) => (playedIn(sc)?.sn ? ` · S${playedIn(sc).sn}` : '');
async function maybeLogScene(s, sc) {
  if (!jTid() || !J() || s.noJLog?.[jTid()]) return;
  await logSceneDialog(s, sc, { auto: true });
}
function logSceneDialog(s, sc, { auto = false } = {}) {
  const j = J(); const tid = jTid();
  if (!tid) { toast('Ouvre une table pour inscrire la scène dans son journal'); return Promise.resolve(); }
  if (!j) { toast('Journal de la table en cours de chargement…'); return Promise.resolve(); }
  const ses = lastSession(); const nextN = (ses?.n || 0) + 1;
  const l = scLieu(sc); const inS = (key, id) => !!ses && (ses[key] || []).includes(id);
  const known = sc.npcs.map((n) => ({ n, jn: scNpcJ(n) }));
  return new Promise((resolve) => {
    dialog(`Inscrire dans la session ${ses ? ses.n : nextN}`, `<p style="margin-top:0">Scène « <b>${esc(sc.nom)}</b> » → ${ses ? `session ${ses.n}${ses.title ? ` (${esc(ses.title)})` : ''}` : `<b>nouvelle session ${nextN}</b> (date du jour) : le journal n’en a pas encore`}.</p>
      <p class="small muted">Ce que tu coches part dans le journal partagé : les joueurs le verront.</p>
      <div class="grid">
        <div class="field"><label>Lieu</label>${l ? `<label class="chk"><input type="checkbox" name="lieu" ${inS('placeIds', l.id) ? 'checked disabled' : 'checked'}> ${placeKind(l)[1]} ${esc(l.name)}${inS('placeIds', l.id) ? ' <small class="muted">(déjà noté)</small>' : ''}</label>` : '<span class="small muted">Aucun lieu du journal relié à cette scène (bloc 📖 de la scène).</span>'}</div>
        ${sc.npcs.length ? `<div class="field"><label>PNJ</label>${known.map(({ n, jn }) => (jn
          ? `<label class="chk"><input type="checkbox" name="npc" value="${esc(jn.id)}" ${inS('npcIds', jn.id) ? 'checked disabled' : 'checked'}> ${npcName(jn)}${inS('npcIds', jn.id) ? ' <small class="muted">(déjà noté)</small>' : ''}</label>`
          : `<div class="jl-reveal"><label class="chk"><input type="checkbox" name="rev" value="${esc(n.id)}"> 👁 Révéler</label><input class="inp" data-rev="${esc(n.id)}" value="${esc(n.nom)}" title="Nom sous lequel les joueurs le connaissent"></div>`)).join('')}</div>` : ''}
        <div class="field"><label>Ajouter au résumé de la session</label><textarea name="sum" rows="3" placeholder="Ce que les joueurs ont vécu dans cette scène (rien n’est recopié de tes notes)…"></textarea></div>
        ${auto ? '<label class="chk"><input type="checkbox" name="nomore"> Ne plus proposer pour ce scénario <small class="muted">(bouton « Inscrire dans la session » sur chaque scène jouée)</small></label>'
          : s.noJLog?.[tid] ? '<label class="chk"><input type="checkbox" name="again"> Proposer de nouveau à chaque fin de scène</label>' : ''}
      </div>`,
    '<button class="btn" id="jl-skip">Passer</button><button class="btn pri" id="jl-ok">Inscrire</button>');
    const g = (n) => dlg.querySelector(`[name=${n}]`);
    dlg.querySelectorAll('[data-rev]').forEach((inp) => { inp.oninput = () => { dlg.querySelector(`[name=rev][value="${inp.dataset.rev}"]`).checked = !!inp.value.trim(); }; });
    const prefs = () => {
      if (g('nomore')?.checked) (s.noJLog ||= {})[tid] = true;
      if (g('again')?.checked && s.noJLog) delete s.noJLog[tid];
    };
    dlg.querySelector('#jl-skip').onclick = () => { prefs(); scen.save(s); closeDlg(); };
    dlg.querySelector('#jl-ok').onclick = () => {
      prefs();
      let sid = ses?.id;
      if (!sid) { sid = jUid(); if (!jApply({ t: 'j:new', session: { id: sid, date: todayISO() } }, false)) return; }
      if (l && g('lieu')?.checked && !inS('placeIds', l.id)) jApply({ t: 'j:placeAdd', place: l, sid }, false);
      dlg.querySelectorAll('[name=npc]:checked:not(:disabled)').forEach((b) => jApply({ t: 'j:npcLink', sid, nid: b.value }, false));
      dlg.querySelectorAll('[name=rev]:checked').forEach((b) => {
        const n = sc.npcs.find((x) => x.id === b.value); const name = dlg.querySelector(`[data-rev="${b.value}"]`).value.trim();
        if (!n || !name) return;
        const id = jUid();
        if (!jApply({ t: 'j:npcAdd', npc: { id, name, role: '', nature: 'inconnu', place: '', attitude: 'inconnu', notes: '' }, sid }, false)) return;
        const real = J().npcs.find((x) => x.id === id) || J().npcs.find((x) => norm(x.name) === norm(name));
        (n.jn ||= {})[tid] = real?.id || id;
      });
      const sum = g('sum').value.trim();
      if (sum) jApply({ t: 'j:append', sid, field: 'summary', text: sum }, false);
      const sn = J().journal.find((x) => x.id === sid)?.n || 0;
      (sc.played ||= {})[tid] = { sid, sn, at: Date.now() };
      scen.save(s); closeDlg(); toast(`Scène inscrite dans la session ${sn}`); render();
    };
    onRealClose(() => resolve());
  });
}
// Page de session (MJ) : scènes jouées pendant cette session, dans l'ordre joué
function sessionScenes(sid) {
  const t = jTid(); if (ui.screen !== 'mj' || !t) return '';
  const out = [];
  for (const s of scen.all()) for (const sc of s.scenes || []) if (sc.played?.[t]?.sid === sid) out.push({ s, sc, at: sc.played[t].at });
  if (!out.length) return '';
  return `<div class="field" style="margin-top:8px"><label>🎬 Scènes jouées <small class="muted">(visible par toi seul)</small></label><div class="jr-chips">${out.sort((a, b) => a.at - b.at).map(({ s, sc }) => `<button class="jr-chip" data-act="j-scene" data-scen="${esc(s.id)}" data-scene="${esc(sc.id)}" title="${esc(s.nom)}">🎬 ${esc(sc.nom)}</button>`).join('')}</div></div>`;
}
function renderSceneCard(s, sc, i) {
  const k = 'scn' + sc.id; const edit = ui.open[k];
  // Scène jouée (et pas en cours) : repliée en tiroir, on arrive directement sur la scène à jouer
  const fk = 'scx' + sc.id; const foldable = sc.done && s.cur !== sc.id && !edit;
  const title = `${i + 1}. ${esc(sc.nom.replace(/^\s*\d+\s*[.)–:-]\s*/, '') || sc.nom)}`;
  if (foldable && !ui.open[fk]) {
    return `<section class="card scene done folded" id="scene-${esc(sc.id)}"><h2 class="click" data-act="toggle" data-key="${fk}" title="Déplier la scène"><span class="fold">▸</span>${title}<span class="badge">Jouée${playedTag(sc)}</span>${sc.live ? '<span class="stamp" style="margin-left:6px">Combat en cours</span>' : ''}<span class="tag">${esc(sc.lieu || scLieu(sc)?.name || '')}</span></h2></section>`;
  }
  const rows = sc.npcs.map((n) => {
    const st = npcStats(n); const w = n.armes[0];
    return `<tr class="click" data-act="sc-npc-edit" data-scene="${esc(sc.id)}" data-key="${esc(n.id)}">
      <td><b>${esc(n.nom)}</b>${n.source ? `<br><small class="muted">${esc(n.source)}</small>` : ''}</td><td>${(+n.qty || 1) > 1 ? '×' + n.qty : ''}</td>
      <td>${w ? `${L(w.att)}<br><small class="muted">${esc(w.n)}${n.armes.length > 1 ? ' +' + (n.armes.length - 1) : ''}</small>` : '—'}</td>
      <td>${L(n.def)}</td><td>${L(n.car.vo)}</td><td>${L(n.car.foi)}</td><td>${L(n.car.pe)}</td>
      <td class="nowrap">${st.bl}/${st.bg}/${st.bf}/${st.ms}</td><td>${st.pf}</td><td>${st.pp || '—'}</td><td>${+n.prot || ''}</td></tr>`;
  }).join('');
  const isCur = s.cur === sc.id;
  return `<section class="card scene${isCur ? ' cur' : ''}${sc.done && !isCur ? ' done' : ''}" id="scene-${esc(sc.id)}">
    <h2 ${foldable ? `class="click" data-act="toggle" data-key="${fk}" title="Replier la scène"` : ''}>${foldable ? '<span class="fold">▾</span>' : ''}${title}${isCur ? '<span class="badge cur">Scène en cours</span>' : sc.done ? `<span class="badge">Jouée${playedTag(sc)}</span>` : ''}${sc.live ? '<span class="stamp" style="margin-left:6px">Combat en cours</span>' : ''}<span class="tag">${esc(sc.lieu || scLieu(sc)?.name || '')}</span></h2>
    ${edit ? `<div class="grid g2" data-scform>${F.text('', 'Nom de la scène', sc.nom, '', `data-scf="nom" data-scene="${esc(sc.id)}"`)}${F.text('', 'Lieu', sc.lieu, '', `data-scf="lieu" data-scene="${esc(sc.id)}"`)}
      <div class="field" style="grid-column:1/-1"><label>Déroulement, indices, réactions des PNJ</label><textarea data-scf="notes" data-scene="${esc(sc.id)}">${esc(sc.notes)}</textarea></div></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-act="sc-scene-up" data-key="${esc(sc.id)}" ${i ? '' : 'disabled'}>Monter</button><button class="btn sm danger" data-act="sc-scene-del" data-key="${esc(sc.id)}">Supprimer la scène</button><span class="spacer"></span><button class="btn sm pri" data-act="toggle" data-key="${k}">Terminé</button></div>`
    : sc.notes ? `<div class="small">${md(sc.notes)}</div>` : ''}
    ${sceneDocs(s, sc)}
    ${sc.npcs.length ? `<div style="overflow-x:auto;margin-top:6px"><table class="ref comp npcs"><tr><th>PNJ (source)</th><th></th><th>Attaque</th><th>Déf.</th><th>Vol.</th><th>Foi</th><th>Per</th><th>BL/BG/BF/MS</th><th>PF</th><th>PP</th><th>Prot.</th></tr>${rows}</table></div>
      ${scenAlerts(sc.npcs)}` : '<div class="empty">Pas d\'adversaire préparé (scène sans combat ?)</div>'}
    ${sceneJournal(s, sc)}
    ${renderChoices(s, sc, edit)}
    ${sceneTables(s, sc)}
    <div class="row" style="margin-top:8px">
      <button class="btn sm pri" data-act="sc-npc-best" data-scene="${esc(sc.id)}">${icon('plus')} Depuis le bestiaire</button>
      <button class="btn sm" data-act="sc-npc-add" data-scene="${esc(sc.id)}">${icon('plus')} PNJ unique</button>
      <button class="btn sm" data-act="sc-npc-import" data-scene="${esc(sc.id)}">Depuis un personnage</button>
      <button class="btn sm" data-act="sc-tab-add" data-scene="${esc(sc.id)}">Table aléatoire</button>
      ${edit ? '' : `<button class="btn sm ghost" data-act="toggle" data-key="${k}">${icon('edit')} Modifier</button>`}
      ${isCur ? '' : `<button class="btn sm ghost" data-act="sc-cur" data-key="${esc(sc.id)}">Jouer cette scène</button>`}
      ${sc.done && jTid() ? `<button class="btn sm ghost" data-act="sc-jlog" data-scene="${esc(sc.id)}">📖 ${playedIn(sc) ? `Session ${playedIn(sc).sn} · compléter` : 'Inscrire dans la session'}</button>` : ''}
      <span class="spacer"></span>
      ${sc.npcs.length ? `<button class="btn sm pri" data-act="sc-live" data-scene="${esc(sc.id)}">${icon('sword')} ${sc.live ? `Reprendre (round ${sc.live.round})` : 'Lancer le combat'}</button>` : ''}
    </div>
  </section>`;
}
function renderNpcEdit(s, sc, n) {
  const st = npcStats(n); const a = R.annexes(npcChar(n));
  const isType = !sc;
  const at = isType ? `data-key="${esc(n.id)}"` : `data-scene="${esc(sc.id)}" data-key="${esc(n.id)}"`;
  const nf = (f) => `data-nf="${f}"`;
  const fromType = !isType && n.typeId && scen.getType(n.typeId);
  return `<section class="card dark"><div class="row"><button class="btn sm ghost" data-act="sc-npc-done">${isType ? 'Bestiaire' : esc(sc.nom)}</button><span class="spacer"></span>
      ${isType ? `<button class="btn sm" data-act="sc-type-dup" ${at}>Dupliquer</button><button class="btn sm danger" data-act="sc-type-del" ${at}>Supprimer du bestiaire</button>`
        : `<button class="btn sm" data-act="sc-npc-tobest" ${at}>${fromType ? 'Mettre à jour le type du bestiaire' : 'Enregistrer dans le bestiaire'}</button><button class="btn sm" data-act="sc-npc-dup" ${at}>Dupliquer</button><button class="btn sm danger" data-act="sc-npc-del" ${at}>Supprimer</button>`}</div>
      ${isType ? '<div class="small muted d" style="margin-top:6px">Type d\'ennemi du bestiaire : les scènes qui l\'utilisent en ont une copie, modifier le type ne change pas les scènes déjà préparées.</div>'
        : fromType ? `<div class="small muted d" style="margin-top:6px">Créé à partir du type « ${esc(fromType.nom)} » du bestiaire.</div>` : ''}</section>
  <div data-scform>${cols2([`
  <section class="card">
    <h2>Identité</h2>
    <div class="grid g2">${F.text('', 'Nom', n.nom, '', nf('nom'))}${F.text('', 'Source (supérieur, organisation…)', n.source, '', nf('source') + ' placeholder="Ex. Démon de Baal, sbire de la Mafia"')}
      ${F.select('', 'Type (seuils, Foi/Chance, 111/666)', n.type, Object.entries(R.TYPES).map(([k2, t]) => [k2, t.n])).replace('<select ', `<select ${nf('type')} `)}
      ${isType ? '' : F.num('', 'Nombre d\'exemplaires', n.qty, '', nf('qty') + ' min="1"')}</div>
  </section>`, `
  <section class="card">
    <h2>Caractéristiques</h2>
    <div class="grid g3 g-md-6">${R.CARACS.map((k2) => F.select('', k2.k === 'foi' && R.TYPES[n.type]?.chance ? 'Chance' : k2.n, n.car[k2.k], lvlOpts(14)).replace('<select ', `<select ${nf('car.' + k2.k)} `)).join('')}</div>
    <h3>Combat</h3>
    <div class="grid g3 g-md-6">
      ${F.select('', 'Défense', n.def, lvlOpts()).replace('<select ', `<select ${nf('def')} `)}
      ${F.num('', 'Protection', n.prot, '', nf('prot'))}
      ${F.num('', 'PP', n.pp, '', nf('pp'))}
      ${F.num('', 'PF', n.pfFix ?? '', '', nf('pfFix') + ` placeholder="${a.pf}"`)}</div>
    <div class="grid g3 g-md-6" style="margin-top:8px">${['BL', 'BG', 'BF', 'MS'].map((g, j) => F.num('', 'Seuil ' + g, n.seuilsFix?.[j] ?? '', '', nf('seuilsFix.' + j) + ` placeholder="${[a.bl, a.bg, a.bf, a.ms][j]}"`)).join('')}</div>
    <p class="small" style="margin:8px 0 0">Retenu : PF <b>${st.pf}</b>, seuils <b>${st.bl}/${st.bg}/${st.bf}/${st.ms}</b>.</p>
    ${rappel('calc', `Calculé d'après les règles : PF ${a.pf} (Fo/2 + Vo/2), seuils ${a.bl}/${a.bg}/${a.bf}/${a.ms} (Fo/2 + ${R.TYPES[n.type]?.bl ?? 2}, ×2, ×3, ×4). Laisser vide pour garder le calcul.`)}
  </section>`, `
  <section class="card">
    <h2>Attaques</h2>
    ${n.armes.map((w, i) => `<div class="grid g3 g-md-6 weap">${F.text('', 'Arme', w.n, '', `data-wf="n" data-i="${i}"`)}
      ${F.select('', 'Niveau d\'attaque', w.att, lvlOpts()).replace('<select ', `<select data-wf="att" data-i="${i}" `)}
      ${F.num('', 'Précision', w.prec, '', `data-wf="prec" data-i="${i}"`)}${F.num('', 'Puissance', w.puis, '', `data-wf="puis" data-i="${i}"`)}
      <label class="small chk"><input type="checkbox" data-wf="melee" data-i="${i}" ${w.melee ? 'checked' : ''}> Contact (+Force)</label>
      <div class="field"><label>&nbsp;</label><button class="btn sm danger" data-act="sc-w-del" data-i="${i}">Retirer</button></div></div>`).join('') || '<div class="empty">Aucune attaque</div>'}
    <div class="row" style="margin-top:8px"><button class="btn sm" data-act="sc-w-add">${icon('plus')} Arme du livre</button><button class="btn sm" data-act="sc-w-free">${icon('plus')} Attaque libre (griffes, pouvoir…)</button></div>
  </section>`, `
  <section class="card">
    <h2>Pouvoirs</h2>
    ${n.pouvoirs.map((p, i) => {
      const d = R.powerDef(p.n) || {}; const par = d.parent ? R.powerDef(d.parent) : null; const k = 'npw' + n.id + i;
      return `<div class="pow"><div class="ph"><div class="pn">${esc(p.n)}</div>
        <select class="inp" style="width:auto" data-pw="${i}">${lvlOpts(14).map(([r, l]) => `<option value="${r}" ${r === +p.r ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="meta">${d.nat ? `<span class="badge ${d.nat}">${d.nat}</span>` : ''}${esc(d.act || par?.act || '')}${d.q && d.q !== '—' ? ' · ' + esc(d.q) : ''}</div>
        ${powSum(d, par)}
        <div class="row" style="margin-top:6px">${d.d || par?.d ? `<button class="btn sm ghost" data-act="toggle" data-key="${k}">${ui.open[k] ? 'Masquer' : 'Description'}</button>` : ''}<button class="btn sm danger" data-act="sc-p-del" data-i="${i}">Retirer</button></div>
        ${ui.open[k] ? `<div class="desc">${esc(d.d || par?.d || '')}</div>` : ''}</div>`;
    }).join('') || '<div class="empty">Aucun</div>'}
    <div class="row" style="margin-top:8px"><button class="btn sm" data-act="sc-p-add">${icon('plus')} Pouvoir</button></div>
    <label class="small chk" style="margin-top:8px"><input type="checkbox" data-nf="esquive" ${n.esquive ? 'checked' : ''}> Esquive acrobatique : les joueurs doivent annoncer leurs attaques physiques</label>
    <label class="small chk"><input type="checkbox" data-nf="volonte" ${n.volonte ? 'checked' : ''}> Volonté supra-normale : les joueurs doivent annoncer leurs attaques mentales</label>
  </section>`, !isType && jTid() ? npcEditJournal(sc, n) : '', `
  <section class="card">
    <h2>Talents et notes</h2>
    <div class="field"><label>Talents utiles</label><textarea data-nf="talents" style="min-height:60px" placeholder="Discrétion 3, Intimidation 4, Conduite 2…">${esc(n.talents)}</textarea></div>
    <div class="field" style="margin-top:8px"><label>Notes (tactique, motivations, butin…)</label><textarea data-nf="notes">${esc(n.notes)}</textarea></div>
  </section>`], [2, 3])}</div>`;
}

// Fiche d'un PNJ de scène : sa fiche dans le journal de la table (ce que savent les joueurs)
function npcEditJournal(sc, n) {
  const j = J(); const at = `data-scene="${esc(sc.id)}" data-key="${esc(n.id)}"`;
  if (!j) return '<section class="card"><h2>Journal de la table</h2><p class="small muted" style="margin:0">Chargement…</p></section>';
  const jn = scNpcJ(n);
  if (!jn) return `<section class="card"><h2>Journal de la table</h2><p class="small" style="margin-top:0">Les joueurs n'ont pas de fiche pour ce PNJ. Révèle-le quand ils le rencontrent (seul le nom part dans le journal partagé), ou relie-le à une fiche qu'ils ont déjà créée.</p>
    <div class="row"><button class="btn sm pri" data-act="sc-jn-link" ${at}>👁 Révéler ou relier</button></div></section>`;
  const [att] = NPC_ATT[jn.attitude] || NPC_ATT.inconnu; const seen = npcSessions(j, jn.id);
  return `<section class="card"><h2>Journal de la table</h2>
    <div class="jr-card-main" style="margin-bottom:6px">${npcFace(jn)}<span class="jr-txt"><b>${npcName(jn)}</b><small>${esc([jn.role, att, jn.nature && jn.nature !== 'inconnu' ? NPC_NAT[jn.nature] : ''].filter(Boolean).join(' · '))}</small></span></div>
    ${jn.notes ? `<p class="small jr-notes" style="margin:0 0 4px">${esc(jn.notes)}</p>` : ''}
    ${secretLines('n', jn.id)}
    ${seen.length ? `<p class="small muted" style="margin:4px 0">Rencontré : ${seen.map((x) => 'S' + x.n).join(', ')}</p>` : ''}
    <div class="row" style="margin-top:6px"><button class="btn sm" data-act="sc-jn-open" ${at}>Ouvrir la fiche du journal</button><button class="btn sm ghost" data-act="sc-jn-unlink" ${at}>Délier</button></div></section>`;
}

// ---- Mémoire des choix des joueurs ----
const KIND = Object.fromEntries(KINDS);
const fmtDay = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const isOpen = (e) => !!e.suite && !e.done; // fil en suspens : une suite reste à jouer
function memoWhere(e) { const s = scen.get(e.scen); const sc = s && curScene(s, e.scene); return s ? s.nom + (sc ? ' › ' + sc.nom : '') : ''; }
// PJ proposés : ceux de la table ouverte et ceux déjà cités dans le journal
function memoPjNames() {
  const t = store.configured && table.current ? table.characters().map((x) => x.c.nom).filter(Boolean) : [];
  return [...new Set([...t, ...scen.pjNames()])].sort((a, b) => a.localeCompare(b, 'fr'));
}
function memoItem(e, here = null) {
  const rap = e.rappel && e.rappel !== here && scen.get(e.rappel); const where = memoWhere(e);
  return `<div class="memo ${e.done ? 'done' : ''}">
    <div class="mh"><span class="badge k-${esc(e.kind)}">${esc(KIND[e.kind] || e.kind)}</span>${e.pjs.map((p) => `<span class="pj">${esc(p)}</span>`).join('')}<span class="spacer"></span><small class="muted">${fmtDay(e.at)}</small></div>
    <div class="mt">${esc(e.txt)}</div>
    ${e.suite ? `<div class="ms"><b>${e.done ? 'Suite' : 'À suivre'} :</b> ${esc(e.suite)}${rap ? ` <small class="muted">(à faire ressortir dans « ${esc(rap.nom)} »)</small>` : ''}</div>` : ''}
    ${e.done && e.res ? `<div class="small muted" style="margin-top:4px">Fil refermé : ${esc(e.res)}</div>` : ''}
    <div class="row" style="margin-top:6px"><small class="muted" style="flex:1">${esc(where)}</small>
      ${e.suite ? `<button class="btn sm ${e.done ? 'ghost' : ''}" data-act="sc-memo-done" data-key="${esc(e.id)}">${e.done ? 'Rouvrir' : 'Refermer le fil'}</button>` : ''}
      <button class="btn sm ghost" data-act="sc-memo-edit" data-key="${esc(e.id)}">${icon('edit')} Modifier</button></div>
  </div>`;
}
function renderMemo() {
  const tid = store.configured ? table.openId : null; const f = ui.memoF;
  const tName = tid && (table.current?.name || table.list().find((x) => x.id === tid)?.name || tid);
  // Journal par table : les choix de cette table et ceux notés sans table ; « Toutes les tables » montre tout
  const all = scen.journal().filter((e) => !tid || f.allTables || !e.table || e.table === tid); const names = memoPjNames(); const scens = scen.all();
  if (f.pj && !names.includes(f.pj)) f.pj = '';
  if (f.scen && !scen.get(f.scen)) f.scen = '';
  const open = all.filter(isOpen);
  const list = all.filter((e) => (!f.open || isOpen(e)) && (!f.pj || e.pjs.includes(f.pj)) && (!f.scen || e.scen === f.scen || e.rappel === f.scen));
  const sel = (id, label, val, opts) => `<div class="field"><label>${label}</label><select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  return `<section class="card dark">
      <div class="row"><div style="flex:1"><div class="type" style="font-size:22px">${all.length} choix noté(s)</div><div class="small muted d">${open.length} fil(s) en suspens${open.filter((e) => !e.rappel).length ? ` · ${open.filter((e) => !e.rappel).length} sans scénario prévu` : ''}</div></div>
        <button class="btn sm pri" data-act="sc-memo-new">${icon('plus')} Noter un choix</button></div>
    </section>
    <section class="card">
      ${tid ? `<div class="seg" style="margin-bottom:8px">${[['0', `Table « ${tName} »`], ['1', 'Toutes les tables']].map(([v, l]) => `<button class="${(f.allTables ? '1' : '0') === v ? 'on' : ''}" data-act="sc-memo-t" data-v="${v}">${esc(l)}</button>`).join('')}</div>` : ''}
      <div class="seg">${[['0', 'Tout le journal'], ['1', `Fils en suspens (${open.length})`]].map(([v, l]) => `<button class="${(f.open ? '1' : '0') === v ? 'on' : ''}" data-act="sc-memo-f" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="grid g2" style="margin-top:8px">${sel('memo-pj', 'Personnage', f.pj, [['', 'Tous'], ...names.map((p) => [p, p])])}${sel('memo-scen', 'Scénario', f.scen, [['', 'Tous'], ...scens.map((x) => [x.id, x.nom])])}</div>
      <div style="margin-top:6px">${list.length ? `<div class="lst">${list.map((e) => memoItem(e)).join('')}</div>` : `<div class="empty">${all.length ? 'Rien avec ces filtres' : 'Aucun choix noté pour l\'instant'}</div>`}</div>
    </section>
    <section class="card">
      <h2>Mémoire de la campagne</h2>
      <div class="row"><button class="btn sm" data-act="sc-memo-import">Importer une mémoire</button>${all.length ? '<button class="btn sm" data-act="sc-memo-export">Exporter la mémoire</button>' : ''}</div>
      ${rappel('memo', `<p>Note ici ce que les joueurs ont décidé (épargner un PNJ, promettre un service à un démon, trahir leur supérieur…) et la <b>suite</b> qu'il faudra leur faire vivre. Une suite non refermée est un <b>fil en suspens</b> ; choisis le scénario où la faire ressortir : elle s'affichera en tête de ce scénario. Dans une scène, prépare les <b>choix possibles</b> (bouton « Modifier » de la scène) : le jour de la partie, touche l'option choisie et c'est noté.</p><p>Le journal est gardé sur cet appareil ; l'export d'un scénario emporte aussi les choix qui le concernent.</p>`, 'Aide')}
    </section>`;
}
function renderScenMemo(s) {
  const all = scen.journal();
  const rap = all.filter((e) => e.rappel === s.id && !e.done);
  const here = all.filter((e) => e.scen === s.id && !rap.includes(e));
  const open = all.filter(isOpen).length;
  return `<section class="card">
    <h2>Choix des joueurs <span class="tag">${here.length + rap.filter((e) => e.scen === s.id).length} noté(s) ici</span></h2>
    ${rap.length ? `<div class="alert">↩ <b>À faire ressortir dans ce scénario</b> : conséquences de choix passés.</div>${rap.map((e) => memoItem(e, s.id)).join('')}` : ''}
    ${here.length ? `<details ${rap.length ? '' : 'open'}><summary class="small muted" style="margin-top:6px">Notés pendant ce scénario (${here.length})</summary>${here.map((e) => memoItem(e, s.id)).join('')}</details>` : ''}
    ${rap.length || here.length ? '' : '<div class="empty">Rien de noté pour l\'instant</div>'}
    <div class="row" style="margin-top:8px"><button class="btn sm pri" data-act="sc-memo-new" data-sid="${esc(s.id)}">${icon('plus')} Noter un choix</button><span class="spacer"></span>
      <button class="btn sm ghost" data-act="sc-memo-all">${open ? `${open} fil(s) en suspens dans la campagne` : 'Journal de la campagne'} ›</button></div>
  </section>`;
}
// Choix possibles préparés dans une scène
function renderChoices(s, sc, edit) {
  const list = sc.choix || [];
  if (!list.length && !edit) return '';
  const at = (ch, extra = '') => `data-scene="${esc(sc.id)}" data-key="${esc(ch.id)}" ${extra}`;
  return `<div class="choix"><h3>Choix possibles</h3>
    ${list.map((ch) => {
      const e = ch.entry && scen.entry(ch.entry);
      return `<div class="ch"><div class="cq"><b>${esc(ch.q)}</b>${edit ? `<button class="btn sm ghost" data-act="sc-ch-edit" ${at(ch)}>${icon('edit')}</button><button class="btn sm danger" data-act="sc-ch-del" ${at(ch)}>${icon('trash')}</button>` : ''}</div>
        ${e ? `<div class="small" style="margin-top:4px"><span class="badge ok">Tranché</span> ${esc(e.txt)}${e.pjs.length ? ` <span class="muted">— ${esc(e.pjs.join(', '))}</span>` : ''}</div>
          <div class="row" style="margin-top:4px"><button class="btn sm ghost" data-act="sc-memo-edit" data-key="${esc(e.id)}">${icon('edit')} Modifier</button><button class="btn sm ghost" data-act="sc-ch-undo" ${at(ch)}>Annuler ce choix</button></div>`
        : `<div class="annexes">${ch.opts.map((o, j) => `<button class="pill light" data-act="sc-ch-pick" ${at(ch, `data-i="${j}"`)}>${esc(o.t)}</button>`).join('')}<button class="pill light" data-act="sc-ch-pick" ${at(ch, 'data-i="-1"')}>Autre…</button></div>
          ${ch.opts.some((o) => o.suite) ? `<div class="small muted" style="margin-top:4px">${ch.opts.filter((o) => o.suite).map((o) => `<b>${esc(o.t)}</b> → ${esc(o.suite)}`).join('<br>')}</div>` : ''}`}
      </div>`;
    }).join('')}
    ${edit ? `<div class="row" style="margin-top:6px"><button class="btn sm" data-act="sc-ch-add" data-scene="${esc(sc.id)}">${icon('plus')} Choix possible</button></div>` : ''}</div>`;
}
function choiceDialog(ch, done) {
  dialog('Choix possible', `<div class="grid">${F.text('q', 'Situation ou dilemme', ch.q, '', 'placeholder="Livrer le traître à Laurent ou le laisser filer ?"')}
    <div class="field"><label>Options, une par ligne (conséquence après « => »)</label><textarea name="opts" style="min-height:120px" placeholder="Le livrer => Laurent leur doit une faveur&#10;Le laisser filer => il revient avec les hommes de Baal">${esc(ch.opts.map((o) => o.t + (o.suite ? ' => ' + o.suite : '')).join('\n'))}</textarea></div></div>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="ch-ok">Enregistrer</button>`);
  dlg.querySelector('[name=q]').focus();
  dlg.querySelector('#ch-ok').onclick = () => {
    const q = dlg.querySelector('[name=q]').value.trim(); if (!q) return toast('Décris la situation');
    ch.q = q;
    ch.opts = dlg.querySelector('[name=opts]').value.split('\n').map((l) => l.trim()).filter(Boolean)
      .map((l) => { const [t, ...r] = l.split('=>'); return { t: t.trim(), suite: r.join('=>').trim() }; }).filter((o) => o.t);
    closeDlg(); done();
  };
}
function memoDialog(e, onSaved) {
  const isNew = !scen.entry(e.id);
  const names = [...new Set([...memoPjNames(), ...e.pjs])];
  const scens = scen.all(); const sOpts = scens.map((x) => [x.id, x.nom]);
  dialog(isNew ? 'Noter un choix' : 'Choix des joueurs', `<div class="grid g2">
    ${F.select('kind', 'Nature', e.kind, KINDS)}${F.select('scen', 'Arrivé pendant', e.scen || '', [['', '—'], ...sOpts])}
    <div class="field full"><label>Ce que les joueurs ont fait ou décidé</label><textarea name="txt" placeholder="Ont épargné le vampire de la rue Saint-Denis contre ses informations">${esc(e.txt)}</textarea></div>
    <div class="field full"><label>Personnages concernés</label><div class="annexes" style="margin-top:0">${names.map((p) => `<label class="chk pjchk"><input type="checkbox" name="pj" value="${esc(p)}" ${e.pjs.includes(p) ? 'checked' : ''}> ${esc(p)}</label>`).join('') || '<span class="small muted">Aucun PJ connu : saisis leurs noms ci-dessous.</span>'}</div>
      <input name="pjx" style="margin-top:6px" placeholder="Autres noms (séparés par des virgules)"></div>
    <div class="field full"><label>Suite à faire vivre (vide si rien à rappeler)</label><textarea name="suite" placeholder="Il leur doit un service… ou les vendra à Baal">${esc(e.suite)}</textarea></div>
    ${F.select('rappel', 'À faire ressortir dans le scénario', e.rappel || '', [['', '— pas encore prévu'], ...sOpts], 'full')}
    ${isNew ? '' : `<label class="chk full"><input type="checkbox" name="done" ${e.done ? 'checked' : ''}> Fil refermé</label>${F.text('res', 'Comment il s\'est refermé', e.res, 'full')}`}
  </div>`, `${isNew ? '' : `<button class="btn danger" id="me-del">${icon('trash')}</button><span class="spacer"></span>`}<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="me-ok">Enregistrer</button>`);
  const g = (n) => dlg.querySelector(`[name=${n}]`);
  const t = g('txt'); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
  dlg.querySelector('#me-ok').onclick = () => {
    const txt = g('txt').value.trim(); if (!txt) return toast('Décris ce qu\'ont fait les joueurs');
    const pjs = [...dlg.querySelectorAll('[name=pj]:checked')].map((x) => x.value).concat(g('pjx').value.split(',').map((x) => x.trim()).filter(Boolean));
    const sid = g('scen').value || null;
    Object.assign(e, { kind: g('kind').value, txt, pjs: [...new Set(pjs)], suite: g('suite').value.trim(), rappel: g('rappel').value || null, scene: sid === e.scen ? e.scene : null, scen: sid });
    if (g('done')) { e.done = g('done').checked; e.res = g('res').value.trim(); }
    scen.saveEntry(e); closeDlg(); toast(isNew ? 'Choix noté' : 'Enregistré'); onSaved?.(e); render();
  };
  const del = dlg.querySelector('#me-del');
  if (del) del.onclick = async () => { closeDlg(); if (await confirmDlg('Supprimer', 'Retirer ce choix du journal ?')) { scen.removeEntry(e.id); render(); } };
}

// ---- Combat en cours ----
function liveCtx(s, sc, unitId) {
  const u = sc.live.units.find((x) => x.uid === unitId); if (!u) return {};
  const n = sc.npcs.find((x) => x.id === u.npc);
  return { u, n, st: n ? npcStats(n) : null, c: n ? npcChar(n, u.bl) : null };
}
function renderLive(s, sc) {
  const lv = sc.live;
  const alive = lv.units.filter((u) => !u.out);
  const pjs = store.configured && table.current ? table.characters() : [];
  return `<section class="card dark">
      <div class="row"><button class="btn sm ghost" data-act="lv-back">Combats</button>${s.impro ? '' : `<button class="btn sm ghost" data-act="mj-sec" data-v="scen">${esc(s.nom)}</button>`}<span class="spacer"></span>
        <span>Round</span><span class="stepper"><button data-act="lv-round" data-v="-1">–</button><b>${lv.round}</b><button data-act="lv-round" data-v="1">+</button></span></div>
      <h2 style="margin:10px 0 0">${icon('sword')} ${s.impro ? `<input class="inp" style="max-width:320px" value="${esc(sc.nom)}" data-lvname="${esc(sc.id)}">` : esc(sc.nom)}</h2>
      <div class="small muted d">${alive.length} adversaire(s) debout sur ${lv.units.length}${sc.lieu ? ' · ' + esc(sc.lieu) : ''}</div>
      ${scenAlerts(sc.npcs.filter((n) => alive.some((u) => u.npc === n.id)))}
      <div class="row" style="margin-top:8px"><button class="btn sm" data-act="lv-add">${icon('plus')} ${lv.units.length ? 'Renfort' : 'Ajouter des adversaires'}</button><button class="btn sm" data-act="sc-memo-new" data-sid="${esc(s.id)}" data-scene="${esc(sc.id)}">${icon('edit')} Noter un choix</button><span class="spacer"></span><button class="btn sm danger" data-act="lv-end">Terminer le combat</button></div>
    </section>
    <div class="cbt"><div class="mj-a">${renderInit(sc)}
    ${pjs.length ? `<section class="card"><h2>Personnages joueurs <span class="tag">toucher pour lancer en secret</span></h2>
      <div style="overflow-x:auto"><table class="ref comp"><tr><th>PJ</th><th>Per</th><th>Vol.</th><th>Foi</th><th>Déf.</th><th>BL/BG/BF/MS</th><th>PF</th><th>Malus</th></tr>
      ${pjs.map((x) => { const c = x.c; const a = R.annexes(c); const cell = (k2, key, v) => `<td><button class="cell" data-act="mj-roll" data-id="${esc(x.id)}" data-k="${k2}" data-key="${esc(key)}">${L(v)}</button></td>`;
        return `<tr><td><b>${esc(c.nom || '?')}</b></td>${cell('car', 'pe', carJ(c, 'pe'))}${cell('car', 'vo', carJ(c, 'vo'))}${cell('car', 'foi', carJ(c, 'foi'))}${cell('tal', 'Défense', talJ(c, 'Défense'))}
          <td>${a.bl}/${a.bg}/${a.bf}/${a.ms}</td><td>${c.pfCur ?? a.pf}/${a.pf}</td><td>${R.woundMalus(c) || ''}</td></tr>`; }).join('')}</table></div></section>` : ''}</div><div class="mj-b lst">${lv.units.map((u) => renderUnit(sc, u)).join('')}</div></div>`;
}
// ---- Onglet Combat du MJ : combats en cours, combats préparés, combat improvisé ----
function liveCombats() {
  const out = [];
  for (const s of scen.all()) for (const sc of s.scenes) if (sc.live) out.push({ s, sc });
  return out.sort((a, b) => (b.sc.live.started || 0) - (a.sc.live.started || 0));
}
function renderMJCombat() {
  const s = scen.get(ui.scenId); const sc = curScene(s, ui.live);
  if (sc?.live) return renderLive(s, sc);
  const live = liveCombats();
  const ready = [];
  for (const x of scen.all()) for (const y of x.scenes) if (!y.live && y.npcs.length && !y.done) ready.push({ s: x, sc: y });
  ready.sort((a, b) => (b.s.cur === b.sc.id) - (a.s.cur === a.sc.id));
  const row = ({ s: x, sc: y }, act, lab) => {
    const lv = y.live; const up = lv ? lv.units.filter((u) => !u.out).length : 0;
    const info = lv ? `round ${lv.round} · ${up}/${lv.units.length} adversaire(s) debout${lv.init ? ' · initiative lancée' : ''}`
      : `${y.npcs.reduce((t, n) => t + (+n.qty || 1), 0)} PNJ préparé(s)${y.lieu ? ' · ' + y.lieu : ''}`;
    return `<div class="init-row"><div style="flex:1;min-width:0"><b>${esc(y.nom)}</b><div class="small muted">${x.cur === y.id && !lv ? '<b style="color:var(--red)">scène en cours</b> · ' : ''}${esc(x.impro ? 'Combat improvisé' : x.nom)} · ${esc(info)}</div></div>
      <button class="btn sm ${lv ? 'pri' : ''}" data-act="${act}" data-sid="${esc(x.id)}" data-scene="${esc(y.id)}">${lab}</button></div>`;
  };
  return `<section class="card dark">
      <h2 style="margin-top:0">${icon('sword')} Combat</h2>
      <div class="row"><button class="btn pri" data-act="mj-cb-impro">${icon('plus')} Combat improvisé</button><button class="btn sm ghost" data-act="mj-sec" data-v="scen">Préparer dans un scénario</button></div>
      ${rappel('cbmj', `Ordre d'initiative, tour en cours, PF et blessures des adversaires, PJ de la table ouverte. Un combat improvisé se lance sans préparer de scénario : ajoute les adversaires depuis le bestiaire ou un PNJ rapide.`, 'Aide')}
    </section>
    ${cols2([`<section class="card"><h2>Combats en cours</h2>${live.length ? live.map((x) => row(x, 'mj-cb-open', 'Reprendre')).join('') : '<div class="empty">Aucun combat en cours</div>'}</section>`, `${ready.length ? `<section class="card"><h2>Combats préparés <span class="tag">scènes avec des PNJ</span></h2>${ready.slice(0, 15).map((x) => row(x, 'mj-cb-open', 'Lancer')).join('')}</section>` : ''}`], [1])}`;
}
// ---- Initiative ----
// sc.live.init = { k: caractéristique testée, diff, order: [{ t: 'u' | 'pj' | 'x', id, ok, mr, r, dice }], turn }
// u : adversaire (unité du combat), pj : personnage de la table ouverte, x : participant ajouté à la main
const INIT_CARS = [['ag', 'Agilité', 'en général'], ['vo', 'Volonté', 'le combat s\'ouvre sur une attaque mentale'], ['pe', 'Perception', 'attaque à distance']];
function fighters(sc) {
  const lv = sc.live; const k = lv.init?.k || 'ag'; const out = [];
  for (const u of lv.units) {
    const n = sc.npcs.find((x) => x.id === u.npc); if (!n) continue;
    out.push({ t: 'u', id: u.uid, nom: u.label, r: n.car[k], char: npcChar(n, u.bl), out: u.out, pf: u.pf, pfMax: npcStats(n).pf });
  }
  if (store.configured && table.current) for (const x of table.characters()) {
    const c = x.c; const a = R.annexes(c); const pf = c.pfCur ?? a.pf;
    out.push({ t: 'pj', id: x.id, nom: c.nom || x.player || 'PJ', r: carJ(c, k), char: c, out: pf <= 0, pf, pfMax: a.pf });
  }
  for (const e of lv.extra || []) out.push({ t: 'x', id: e.id, nom: e.nom, r: null, char: null, out: false });
  return out;
}
const fKey = (f) => f.t + ':' + f.id;
function initTest(f, ini) {
  if (f.r == null || !f.char) return { ok: null, mr: null }; // participant ajouté à la main : MR annoncée par le joueur
  const diff = R.DIFFICULTES.find((d) => d.k === ini.diff)?.s || 0;
  const st = R.seuilStandard(f.r, diff + R.woundMalus(f.char));
  const res = R.resolve(R.rollD666(), { seuil: st.seuil, mrLevel: R.lvlInt(st.eff), foi: f.char.car.foi, camp: R.typeOf(f.char).camp });
  return { ok: !!res.ok, mr: res.ok ? res.mr : null, dice: res.dice.join('') };
}
// Réussites d'abord (MR décroissante, puis niveau testé), puis échecs, puis MR pas encore annoncées
const initRank = (e) => (e.ok ? 2 : e.ok === false ? 1 : 0);
const initCmp = (a, b) => initRank(b) - initRank(a) || (b.mr ?? -99) - (a.mr ?? -99) || (b.r ?? 0) - (a.r ?? 0);
function sortInit(ini) {
  const cur = ini.order[ini.turn];
  ini.order.sort(initCmp);
  ini.turn = Math.max(0, cur ? ini.order.indexOf(cur) : 0);
}
// Place un seul participant (nouveau ou MR modifiée) sans défaire l'ordre réglé à la main avec ▲▼
function placeInit(ini, e) {
  const cur = ini.order[ini.turn];
  const i = ini.order.indexOf(e); if (i >= 0) ini.order.splice(i, 1);
  const j = ini.order.findIndex((x) => initCmp(e, x) < 0);
  ini.order.splice(j < 0 ? ini.order.length : j, 0, e);
  ini.turn = Math.max(0, cur ? ini.order.indexOf(cur) : 0);
}
function renderInit(sc) {
  const lv = sc.live; const ini = lv.init; const fs = fighters(sc);
  const byKey = new Map(fs.map((f) => [fKey(f), f]));
  if (!ini) {
    return `<section class="card"><h2>Initiative</h2>
      <p class="small" style="margin-top:0">Jet au premier tour seulement, ensuite chacun joue dans l'ordre. ${fs.length ? `${fs.length} participant(s) : ${esc(fs.map((f) => f.nom).join(', '))}.` : 'Ajoute d\'abord des adversaires.'}</p>
      <div class="row"><button class="btn pri" data-act="lv-init" ${fs.length ? '' : 'disabled'}>${icon('die')} Lancer l'initiative</button><button class="btn sm" data-act="lv-iadd">${icon('plus')} Participant</button></div></section>`;
  }
  const car = INIT_CARS.find(([k]) => k === ini.k);
  const cur = ini.order[ini.turn]; const curF = cur && byKey.get(fKey(cur));
  const rows = ini.order.map((e, i) => {
    const f = byKey.get(fKey(e)); if (!f) return '';
    const res = e.ok ? `MR <b>${e.mr}</b>` : e.ok === false ? 'échec' : '<i>à annoncer</i>';
    const pf = f.pfMax ? `<span class="small muted">PF ${f.pf}/${f.pfMax}</span>` : '';
    return `<div class="init-row ${i === ini.turn ? 'cur' : ''} ${f.out ? 'out' : ''}">
      <span class="init-n">${i + 1}</span>
      <div style="flex:1;min-width:0"><b ${f.t === 'u' ? `data-act="lv-igo" data-key="${esc(f.id)}" style="cursor:pointer"` : ''}>${esc(f.nom)}</b> <span class="badge ${f.t === 'u' ? 'no' : ''}">${f.t === 'u' ? 'PNJ' : 'PJ'}</span>${f.out ? ' <span class="small muted">hors de combat</span>' : ''}<div>${pf}</div></div>
      <button class="pill light" data-act="lv-iset" data-key="${esc(fKey(e))}" title="Saisir la MR annoncée">${res}</button>
      <span class="stepper"><button data-act="lv-imove" data-key="${esc(fKey(e))}" data-v="-1" title="Monter">▲</button><button data-act="lv-imove" data-key="${esc(fKey(e))}" data-v="1" title="Descendre">▼</button></span>
      ${f.t === 'x' ? `<button class="ibtn" style="width:30px;height:30px" data-act="lv-idel" data-key="${esc(fKey(e))}" title="Retirer">${icon('x')}</button>` : ''}
    </div>`;
  }).join('');
  const inOrder = new Set(ini.order.map(fKey));
  const missing = fs.filter((f) => !inOrder.has(fKey(f)));
  return `<section class="card init">
    <h2>Initiative <span class="tag">${esc(car ? car[1] : '')}${ini.diff === 'tres' ? ', Très difficile (surprise)' : ''}</span></h2>
    <div class="init-now">${curF ? `Round ${lv.round} · à <b>${esc(curF.nom)}</b> de jouer` : 'Ordre du tour'}</div>
    ${rows}
    ${missing.length ? `<div class="small" style="margin-top:8px"><b>Pas encore placés :</b> ${missing.map((f) => `<button class="pill light" data-act="lv-iroll" data-key="${esc(fKey(f))}">${esc(f.nom)} ${f.r == null ? '· saisir' : '· lancer'}</button>`).join(' ')}</div>` : ''}
    <div class="row" style="margin-top:10px"><button class="btn pri" data-act="lv-inext">Tour suivant</button><span class="spacer"></span>
      <button class="btn sm" data-act="lv-iadd">${icon('plus')} Participant</button><button class="btn sm ghost" data-act="lv-init">Relancer</button></div>
    ${rappel('init', `Les PJ sont lancés en secret par le MJ ; touche un résultat pour saisir la MR annoncée par un joueur (vide = échec). Les blessures ouvertes comptent dans le jet.`)}
  </section>`;
}
function initDialog(s, sc) {
  const pjs = fighters(sc).some((f) => f.t !== 'u');
  dialog('Initiative', `<div class="field"><label>Caractéristique testée</label><select id="in-k">${INIT_CARS.map(([k, n, w]) => `<option value="${k}" ${sc.live.init?.k === k ? 'selected' : ''}>${n} — ${w}</option>`).join('')}</select></div>
    <div class="field"><label>Situation</label><select id="in-d"><option value="difficile">Normale (Difficile)</option><option value="tres" ${sc.live.init?.diff === 'tres' ? 'selected' : ''}>Surprise des deux camps (Très difficile : qui échoue ne joue pas ce tour)</option></select></div>
    ${pjs ? '<label class="chk"><input type="checkbox" id="in-pj" checked> Lancer aussi pour les PJ (sinon chaque joueur annonce sa MR)</label>' : ''}
    <p class="small muted">Embuscade : test de Perception des victimes opposé à la Discrétion des embusqués (le moins discret), à faire avant avec le lanceur de dés. Duel : jet d'Agilité opposé.</p>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="in-ok">Lancer</button>`);
  dlg.querySelector('#in-ok').onclick = () => {
    const rollPj = dlg.querySelector('#in-pj')?.checked !== false;
    const ini = { k: dlg.querySelector('#in-k').value, diff: dlg.querySelector('#in-d').value, order: [], turn: 0 };
    closeDlg();
    sc.live.init = ini; // fighters() lit la caractéristique choisie
    ini.order = fighters(sc).map((f) => ({ t: f.t, id: f.id, r: f.r, ...(f.t === 'pj' && !rollPj ? { ok: null, mr: null } : initTest(f, ini)) }));
    ini.turn = -1; sortInit(ini); ini.turn = 0;
    const first = ini.order.find((e) => e.ok);
    scen.save(s); render();
    toast(first ? `Initiative lancée : ${fighters(sc).find((f) => fKey(f) === fKey(first))?.nom} commence` : 'Initiative lancée');
  };
}
async function initAction(act, b, s, sc) {
  const lv = sc.live; const ini = lv.init; const key = b.dataset.key;
  const save = () => { scen.save(s); render(); };
  switch (act) {
    case 'lv-init': return initDialog(s, sc);
    case 'lv-iadd': {
      const nom = await ask('Participant', 'Nom (PJ sans table partagée, allié, PNJ joué à part…)'); if (!nom?.trim()) return;
      const e = { id: newNpc().id, nom: nom.trim() };
      (lv.extra ||= []).push(e);
      if (ini) placeInit(ini, { t: 'x', id: e.id, r: null, ok: null, mr: null });
      return save();
    }
    case 'lv-igo': { const el = document.getElementById('u-' + key); return el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }
  if (!ini) return;
  const idx = ini.order.findIndex((e) => fKey(e) === key);
  switch (act) {
    case 'lv-iroll': {
      const f = fighters(sc).find((x) => fKey(x) === key); if (!f) return;
      const e = { t: f.t, id: f.id, r: f.r, ...initTest(f, ini) }; placeInit(ini, e);
      if (f.r == null) return save();
      toast(`${f.nom} : ${e.ok ? 'MR ' + e.mr : 'échec'}`); return save();
    }
    case 'lv-iset': {
      if (idx < 0) return;
      const f = fighters(sc).find((x) => fKey(x) === key);
      const v = await ask(f?.nom || 'Initiative', 'MR d\'initiative (vide = échec)', ini.order[idx].mr ?? '');
      if (v === null) return;
      const e = ini.order[idx];
      if (String(v).trim() === '') { e.ok = false; e.mr = null; } else if (Number.isFinite(+v)) { e.ok = true; e.mr = +v; } else return toast('Nombre invalide');
      placeInit(ini, e); return save();
    }
    case 'lv-imove': {
      const j = idx + +b.dataset.v; if (idx < 0 || j < 0 || j >= ini.order.length) return;
      const cur = ini.order[ini.turn];
      [ini.order[idx], ini.order[j]] = [ini.order[j], ini.order[idx]];
      ini.turn = Math.max(0, ini.order.indexOf(cur)); return save();
    }
    case 'lv-idel': {
      if (idx < 0) return;
      const cur = ini.order[ini.turn]; const [e] = ini.order.splice(idx, 1);
      if (e.t === 'x') lv.extra = (lv.extra || []).filter((x) => x.id !== e.id);
      ini.turn = cur === e ? Math.min(idx, ini.order.length - 1) : ini.order.indexOf(cur);
      ini.turn = Math.max(0, ini.turn); return save();
    }
    case 'lv-inext': {
      const byKey = new Map(fighters(sc).map((f) => [fKey(f), f]));
      const n = ini.order.length; if (!n) return;
      let i = ini.turn; let wrapped = false;
      for (let step = 0; step < n; step++) {
        i++; if (i >= n) { i = 0; wrapped = true; }
        const f = byKey.get(fKey(ini.order[i]));
        if (f && !f.out) break;
      }
      ini.turn = i;
      if (wrapped) lv.round++;
      const f = byKey.get(fKey(ini.order[i]));
      toast(`${wrapped ? `Round ${lv.round} · ` : ''}à ${f?.nom || '?'} de jouer`);
      save();
      if (f?.t === 'u') document.getElementById('u-' + f.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
  }
}
function renderUnit(sc, u) {
  const n = sc.npcs.find((x) => x.id === u.npc);
  if (!n) return '';
  const st = npcStats(n); const c = npcChar(n, u.bl); const malus = R.woundMalus(c);
  const at = (extra = '') => `data-u="${esc(u.uid)}" ${extra}`;
  const pill = (lab, r, kind, key) => `<button class="pill light" data-act="lv-roll" ${at(`data-k="${kind}" data-key="${esc(key)}"`)}>${lab} <b>${L(r)}</b></button>`;
  const open = u.bl.map((b, i) => ({ b, i }));
  const ini = sc.live.init; const cur = ini && ini.order[ini.turn];
  const isCur = cur && cur.t === 'u' && cur.id === u.uid;
  return `<section class="card unit ${u.out ? 'out' : ''} ${isCur ? 'cur' : ''}" id="u-${esc(u.uid)}">
    <h2>${isCur ? '▶ ' : ''}${esc(u.label)}${u.out ? '<span class="stamp" style="margin-left:6px">Hors de combat</span>' : ''}<span class="tag">${esc(n.source || R.TYPES[n.type]?.n || '')}</span></h2>
    <div class="tracker"><span class="lab">PF</span>${bar(u.pf, st.pf, 'pf')}<span class="stepper"><button data-act="lv-pf" ${at('data-v="-1"')}>–</button><button data-act="lv-pf" ${at('data-v="1"')}>+</button></span></div>
    ${st.pp ? `<div class="tracker" style="margin-top:6px"><span class="lab">PP</span>${bar(u.pp, st.pp)}<span class="stepper"><button data-act="lv-pp" ${at('data-v="-1"')}>–</button><button data-act="lv-pp" ${at('data-v="1"')}>+</button></span></div>` : ''}
    <div class="annexes">
      ${n.armes.map((w, i) => `<button class="btn sm pri" data-act="lv-attack" ${at(`data-i="${i}"`)}>${icon('sword')} ${esc(w.n)} ${L(w.att)}</button>`).join('')}
      ${pill('Défense', n.def, 'def', '')}${pill('Vo', n.car.vo, 'car', 'vo')}${pill('Pe', n.car.pe, 'car', 'pe')}${pill(R.usesChance(c) ? 'Ch' : 'Foi', n.car.foi, 'car', 'foi')}
    </div>
    <div class="annexes"><span class="pill light">BL <b>${st.bl}</b> BG <b>${st.bg}</b> BF <b>${st.bf}</b> MS <b>${st.ms}</b></span>${+n.prot ? `<span class="pill light">Prot. <b>${n.prot}</b></span>` : ''}
      ${malus ? `<span class="pill" style="background:var(--red)">malus <b>${malus}</b></span>` : ''}</div>
    ${open.length ? `<div style="margin-top:6px">${open.map(({ b, i }) => `<div class="wound"><span class="g ${b.g}">${b.g}</span><div class="tn">${R.BLESSURES[b.g].n}${b.note ? ' <small class="muted">' + esc(b.note) + '</small>' : ''}${b.ouverte ? '' : ' <small class="muted">(refermée)</small>'}</div>
      ${b.ouverte ? `<button class="btn sm" data-act="lv-wclose" ${at(`data-i="${i}"`)}>Refermer</button>` : ''}<button class="ibtn" style="width:32px;height:32px" data-act="lv-wdel" ${at(`data-i="${i}"`)}>${icon('x')}</button></div>`).join('')}</div>` : ''}
    ${n.pouvoirs.length ? `<div class="small" style="margin-top:8px">${n.pouvoirs.map((p, i) => {
      const d = R.powerDef(p.n) || {}; const par = d.parent ? R.powerDef(d.parent) : null; const cost = ppCostOf(d.act || par?.act);
      return `<button class="pill light" data-act="lv-pow" ${at(`data-i="${i}"`)} title="${esc([d.s || par?.s, d.act || par?.act].filter(Boolean).join(' — '))}">${esc(p.n)} <b>${p.r ? L(p.r) : '—'}</b>${cost ? ` <small>${cost} PP</small>` : ''}</button>`;
    }).join(' ')}</div>` : ''}
    ${n.talents ? `<div class="small muted" style="margin-top:6px">${esc(n.talents)}</div>` : ''}
    ${n.notes ? `<details class="small" style="margin-top:6px"><summary class="muted">Notes ▾</summary><div style="white-space:pre-line">${esc(n.notes)}</div></details>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn sm dark" data-act="lv-hit" ${at()}>Encaisser un coup</button><span class="spacer"></span><button class="btn sm ghost" data-act="lv-out" ${at()}>${u.out ? 'Remettre en jeu' : 'Hors de combat'}</button></div>
  </section>`;
}
function lvHit(s, sc, u, n, save = () => scen.save(s)) {
  const st = npcStats(n);
  dialog('Encaisser : ' + esc(u.label), `<div class="grid g2">${F.num('dmg', 'Niveau de dommage reçu', '')}${F.num('prot', 'Protection à retirer', +n.prot || 0)}${F.text('note', 'Localisation, arme…', '', 'full')}</div>
    <div id="hit-res" class="verdict" style="margin-top:10px"></div><p class="small muted">Seuils : BL ${st.bl}, BG ${st.bg}, BF ${st.bf}, MS ${st.ms}. Couverture partielle : armure ignorée sur un double ou un triple ; importante : sur un triple.</p>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="hit-ok">Appliquer</button>`);
  const calc = () => {
    const g = gravite((+dlg.querySelector('[name=dmg]').value || 0) - (+dlg.querySelector('[name=prot]').value || 0), st);
    dlg.querySelector('#hit-res').textContent = g ? `${R.BLESSURES[g].n} (–${R.BLESSURES[g].pf} PF)` : 'Pas de blessure';
    return g;
  };
  dlg.querySelectorAll('input').forEach((x) => { x.oninput = calc; });
  dlg.querySelector('[name=dmg]').focus();
  dlg.querySelector('#hit-ok').onclick = () => {
    const g = calc(); const note = dlg.querySelector('[name=note]').value; closeDlg();
    if (g) {
      u.bl.push({ g, ouverte: true, note });
      u.pf -= R.BLESSURES[g].pf;
      const c = npcChar(n);
      if (g === 'MS') toast(R.typeOf(c).camp === 'neutre' && R.usesChance(c) ? `${u.label} : mort subite, il meurt…` : `${u.label} : mort subite ! Test standard de Force pour survivre`);
      else if (u.pf <= 0) toast(`${u.label} : plus de PF, hors de combat`);
      else toast(`${u.label} : ${R.BLESSURES[g].n}, –${R.BLESSURES[g].pf} PF`);
      if (u.pf <= 0 || g === 'MS') u.out = true;
      save();
    }
    render();
  };
}
function npcAttack(u, n, w) {
  const fo = R.lvlInt(n.car.fo);
  return openRoll({ label: `${u.label} — ${w.n}`, r: w.att, prec: +w.prec || 0, char: npcChar(n, u.bl), kind: 'attaque', sits: weaponSits(w), after: (res) => {
    const dmg = res.mr + (+w.puis || 0) + (w.melee ? fo : 0);
    return `Dommages : <b style="font-size:20px;color:#fff">${dmg}</b> <span class="muted">(MR ${res.mr} + puissance ${sgn(+w.puis || 0)}${w.melee ? ' + Force ' + fo : ''})</span>`;
  } });
}
function scenChange(el) {
  const s = scen.get(ui.scenId);
  const d = el.dataset; let v = el.type === 'checkbox' ? el.checked : el.value;
  let redraw = el.tagName === 'SELECT' || el.type === 'checkbox';
  if (d.sf) { if (!s) return; s[d.sf] = v; if (d.sf === 'nom') redraw = true; }
  else if (d.scf) { const sc = curScene(s, d.scene); if (sc) sc[d.scf] = v; }
  else {
    const n = npcTarget(s); if (!n) return;
    if (d.nf) {
      const [f, sub] = d.nf.split('.');
      if (f === 'car') n.car[sub] = +v;
      else if (f === 'seuilsFix') { n.seuilsFix ||= ['', '', '', '']; n.seuilsFix[+sub] = v === '' ? '' : +v; if (n.seuilsFix.every((x) => x === '')) n.seuilsFix = null; redraw = true; }
      else if (f === 'pfFix') { n.pfFix = v === '' ? null : +v; redraw = true; }
      else if (['def', 'prot', 'pp'].includes(f)) n[f] = +v || 0;
      else if (f === 'qty') n.qty = Math.max(1, +v || 1);
      else n[f] = v;
    } else if (d.wf) { const w = n.armes[+d.i]; if (w) w[d.wf] = d.wf === 'n' ? v : d.wf === 'melee' ? v : +v || 0; }
    else if (d.pw != null) { n.pouvoirs[+d.pw].r = +v; }
  }
  scen.save(s);
  if (redraw) render();
}
async function scenAction(act, b) {
  const key = b.dataset.key; const s = scen.get(ui.scenId);
  const sc = s && curScene(s, b.dataset.scene || ui.npcEdit?.scene || ui.live);
  const n = npcTarget(s);
  const go = (id) => { ui.scenId = id; ui.npcEdit = null; ui.live = null; if (id) localStorage.setItem('insmv.scen', id); else localStorage.removeItem('insmv.scen'); localStorage.removeItem('insmv.live'); render(); window.scrollTo(0, 0); };
  const save = () => { scen.save(s); render(); };
  switch (act) {
    case 'sc-open': { go(key); const o = scen.get(key); if (o?.cur && o.scenes.some((x) => x.done)) scrollToScene(o.cur); return; }
    case 'sc-back': return go(null);
    case 'sc-create': {
      const nom = document.getElementById('sc-name').value.trim();
      if (!nom) return toast('Donne un titre au scénario');
      return go(scen.create(nom).id);
    }
    case 'sc-library': return libraryDialog(go);
    case 'sc-import': return pickJSON((txt) => {
      const r = scen.importScenarios(txt);
      return `${r.scenarios} scénario(s) importé(s)${r.types ? `, ${r.types} type(s) d'ennemis ajouté(s) au bestiaire` : ''}${r.memo ? `, ${r.memo} choix des joueurs` : ''}`;
    });
    case 'sc-type-import': return pickJSON((txt) => {
      const r = scen.importTypes(txt);
      return `${r.types} type(s) d'ennemis ajouté(s) au bestiaire${r.already ? ` (${r.already} déjà présent(s))` : ''}`;
    });
    // ---- mémoire des choix ----
    case 'sc-memo-new': return memoDialog(newEntry({ scen: b.dataset.sid || (ui.mjSec === 'journal' && ui.memoF.scen) || null, scene: b.dataset.scene || null }));
    case 'sc-memo-edit': { const e = scen.entry(key); return e && memoDialog(e); }
    case 'sc-memo-done': {
      const e = scen.entry(key); if (!e) return;
      if (e.done) { e.done = false; scen.saveEntry(e); return render(); }
      const res = await ask('Refermer le fil', 'Comment ça s\'est terminé ? (facultatif)', e.res);
      if (res === null) return;
      e.done = true; e.res = res.trim(); scen.saveEntry(e); toast('Fil refermé'); return render();
    }
    case 'sc-memo-t': ui.memoF.allTables = b.dataset.v === '1'; return render();
    case 'sc-memo-all': ui.mjSec = 'journal'; ui.memoF = { ...ui.memoF, open: true, pj: '', scen: '' }; localStorage.setItem('insmv.mjsec', 'journal'); render(); return window.scrollTo(0, 0);
    case 'sc-memo-f': ui.memoF.open = b.dataset.v === '1'; return render();
    case 'sc-memo-export': return download('memoire-campagne-insmv.json', scen.exportJournal());
    case 'sc-memo-import': return pickJSON((txt) => { const r = scen.importJournal(txt); return `${r.memo} choix ajouté(s) au journal${r.already ? ` (${r.already} déjà présent(s))` : ''}`; });
    case 'sc-ch-add': { const ch = newChoice(); return choiceDialog(ch, () => { (sc.choix ||= []).push(ch); save(); }); }
    case 'sc-ch-edit': case 'sc-ch-del': case 'sc-ch-pick': case 'sc-ch-undo': {
      const ch = (sc?.choix || []).find((x) => x.id === key); if (!ch) return;
      if (act === 'sc-ch-edit') return choiceDialog(ch, save);
      if (act === 'sc-ch-del') {
        if (!(await confirmDlg('Supprimer', `Retirer le choix « ${esc(ch.q)} » de la scène ?${ch.entry ? ' (Ce qui a été noté dans le journal est conservé.)' : ''}`))) return;
        sc.choix = sc.choix.filter((x) => x !== ch); return save();
      }
      if (act === 'sc-ch-undo') {
        if (!(await confirmDlg('Annuler ce choix', 'Effacer ce qui a été noté dans le journal pour ce choix ?'))) return;
        scen.removeEntry(ch.entry); ch.entry = null; return save();
      }
      const o = ch.opts[+b.dataset.i];
      return memoDialog(newEntry({ scen: s.id, scene: sc.id, txt: `${ch.q} → ${o ? o.t : ''}`, suite: o?.suite || '' }), (e) => { ch.entry = e.id; scen.save(s); });
    }
    // ---- bestiaire ----
    case 'sc-type-new': { const t = scen.newType(); ui.npcEdit = { type: t.id }; render(); return window.scrollTo(0, 0); }
    case 'sc-type-edit': ui.npcEdit = { type: key }; render(); return window.scrollTo(0, 0);
    case 'sc-type-dup': { const t = scen.dupType(key); ui.npcEdit = { type: t.id }; toast('Type dupliqué'); render(); return window.scrollTo(0, 0); }
    case 'sc-type-del':
      if (!(await confirmDlg('Supprimer', `Retirer « ${esc(n.nom)} » du bestiaire ? Les PNJ déjà placés dans des scènes sont conservés.`))) return;
      scen.removeType(key); ui.npcEdit = null; render(); return window.scrollTo(0, 0);
    case 'sc-type-export': return download('bestiaire-insmv.json', scen.exportTypes());
    case 'sc-type-book':
      return chooseList('Bestiaire des livres', BOOK.map((t) => ({ t, label: (scen.getType(t.id) ? '✓ ' : '') + t.nom, sub: `${t.book}${t.source ? ' · ' + t.source : ''} · ${npcSummary(t)}` })), (it) => {
        const had = scen.getType(it.t.id); const t = scen.adoptBook(it.t);
        ui.npcEdit = { type: t.id }; toast(had ? 'Déjà dans ton bestiaire' : `${t.nom} ajouté à ton bestiaire`); render(); window.scrollTo(0, 0);
      });
    case 'sc-type-quick': {
      const q = await askQuickNpc(); if (!q) return;
      const t = scen.saveAsType(q); ui.npcEdit = { type: t.id }; toast(`${t.nom} ajouté à ton bestiaire`); render(); return window.scrollTo(0, 0);
    }
    case 'sc-type-char': {
      const list = store.list();
      if (!list.length) return toast('Aucun personnage dans le Grimoire');
      return chooseList('Type depuis un personnage', list.map((c) => ({ c, label: c.nom || 'Sans nom', sub: supLine(c) })), (it) => {
        const t = scen.saveAsType(npcFromCharacter({ ...it.c, effets: [] }, weaponLevel)); toast(`${t.nom} ajouté au bestiaire`); render();
      });
    }
    case 'sc-npc-best': {
      return chooseList('Depuis le bestiaire', typeItems(), async (it) => {
        if (it.book) it.t = scen.adoptBook(it.t);
        const q = await askQty(it.t.nom); if (!q) return;
        const ex = sc.npcs.find((x) => x.typeId === it.t.id && x.nom === it.t.nom);
        if (ex) ex.qty = (+ex.qty || 1) + q; else sc.npcs.push(scen.instantiate(it.t.id, q));
        scen.save(s); toast(`${q} × ${it.t.nom}${ex ? ` (${ex.qty} en tout)` : ''}`); render();
      });
    }
    case 'sc-npc-tobest': {
      const upd = n.typeId && scen.getType(n.typeId);
      if (upd && !(await confirmDlg('Bestiaire', `Remplacer le type « ${esc(upd.nom)} » du bestiaire par ce PNJ ? (Les autres scènes ne changent pas.)`))) return;
      scen.saveAsType(n); toast(upd ? 'Type mis à jour' : `${n.nom} enregistré dans le bestiaire`); return save();
    }
    // ---- documents de scène (lettre, photo, plan) ----
    case 'sc-doc-add': return sc && chooseImage(false, async (file) => {
      try { docEditDialog(s, sc, null, await readPortrait(file, ...DOC_MAX)); } catch (e) { toast(e.message || 'Image illisible'); }
    });
    case 'sc-doc-open': { const d = (sc?.docs || []).find((x) => x.id === key); if (d) docViewMJ(s, sc, d); return; }
    // ---- liens avec le journal de campagne de la table ----
    case 'sc-jlog': return sc && logSceneDialog(s, sc);
    case 'sc-jl-link': return sc && sceneLieuLink(s, sc);
    case 'sc-jl-open': { const l = sc && scLieu(sc); if (l) placeDialog(l); return; }
    case 'sc-jl-unlink': if (sc?.jl) { delete sc.jl[jTid()]; save(); } return;
    case 'sc-jn-link': case 'sc-jn-open': case 'sc-jn-unlink': {
      const pn = sc?.npcs.find((x) => x.id === key); if (!pn) return;
      if (act === 'sc-jn-link') return sceneNpcLink(s, sc, pn);
      if (act === 'sc-jn-open') { const jn = scNpcJ(pn); if (jn) npcDialog(jn); return; }
      if (pn.jn) { delete pn.jn[jTid()]; save(); } return;
    }
    case 'sc-export': return download(s.nom.replace(/\W+/g, '_') + '.scenario.json', scen.exportOne(s.id));
    case 'sc-dup': toast('Scénario dupliqué'); return go(scen.duplicate(s.id).id);
    case 'sc-del': if (await confirmDlg('Supprimer', `Supprimer définitivement le scénario « ${esc(s.nom)} » ?`)) { scen.remove(s.id); go(null); } return;
    case 'sc-tab-add': return addTableDialog(s, b.dataset.scene ? sc : null);
    case 'sc-tab-del': { const o = b.dataset.scene ? sc : s; if (o) o.tables = (o.tables || []).filter((x) => x !== key); return save(); }
    case 'sc-scene-add': { const x = newScene(`Scène ${s.scenes.length + 1}`); s.scenes.push(x); ui.open['scn' + x.id] = true; return save(); }
    case 'sc-cur': { // cette scène devient la scène en cours et se place après les scènes jouées
      if (!(await beginScene(s, key))) return;
      save(); return scrollToScene(key);
    }
    case 'sc-next': { // la scène en cours est jouée ; on passe à la prochaine scène non jouée
      const i = curIdx(s); if (i < 0) return;
      const was = s.scenes[i]; was.done = true; delete ui.open['scn' + was.id];
      await maybeLogScene(s, was);
      const nx = nextScene(s, s.scenes.indexOf(was));
      if (nx) await beginScene(s, nx.id, { ask: false }); else { s.cur = null; toast('Scénario terminé'); }
      save(); return nx ? scrollToScene(nx.id) : window.scrollTo(0, 0);
    }
    // Les joueurs font autre chose : scène créée sur le moment, qui devient la scène en cours
    case 'sc-impro': {
      const nom = (await ask('Scène imprévue', 'Ce que font les joueurs', ''))?.trim(); if (!nom) return;
      const x = newScene(nom); s.scenes.push(x);
      if (!(await beginScene(s, x.id))) { s.scenes = s.scenes.filter((y) => y !== x); return; }
      ui.open['scn' + x.id] = true; save(); return scrollToScene(x.id);
    }
    // Scène préparée à un endroit précis de la liste (entre deux scènes à jouer)
    case 'sc-scene-ins': {
      const nom = (await ask('Nouvelle scène', 'Nom de la scène', ''))?.trim(); if (!nom) return;
      const x = newScene(nom); s.scenes.splice(Math.max(0, Math.min(s.scenes.length, +b.dataset.i)), 0, x);
      ui.open['scn' + x.id] = true; save(); return scrollToScene(x.id);
    }
    case 'sc-goto': return scrollToScene(key);
    case 'sc-finish': { // fin anticipée : la scène en cours compte comme jouée, les suivantes restent non jouées
      if (!(await confirmDlg('Terminer le scénario', `Marquer « ${esc(s.nom)} » comme terminé ? Les scènes suivantes resteront non jouées.`))) return;
      const i = curIdx(s); const was = s.scenes[i]; if (was) was.done = true;
      s.cur = null; s.fini = true;
      if (was) await maybeLogScene(s, was); toast('Scénario terminé'); save(); return window.scrollTo(0, 0);
    }
    case 'sc-reset':
      s.fini = false; s.cur = s.scenes[0]?.id || null; s.scenes.forEach((x) => { x.done = false; }); save(); return window.scrollTo(0, 0);
    case 'sc-scene-up': { const i = s.scenes.findIndex((x) => x.id === key); if (i > 0) s.scenes.splice(i - 1, 0, s.scenes.splice(i, 1)[0]); return save(); }
    case 'sc-scene-del': {
      const x = curScene(s, key);
      if (!(await confirmDlg('Supprimer', `Supprimer la scène « ${esc(x.nom)} » et ses ${x.npcs.length} PNJ ?`))) return;
      if (s.cur === key) s.cur = null;
      s.scenes = s.scenes.filter((y) => y.id !== key); return save();
    }
    case 'sc-npc-add': { const x = newNpc(); sc.npcs.push(x); scen.save(s); ui.npcEdit = { scene: sc.id, npc: x.id }; render(); return window.scrollTo(0, 0); }
    case 'sc-npc-import': {
      const list = store.list();
      if (!list.length) return toast('Aucun personnage dans le Grimoire');
      return chooseList('PNJ depuis un personnage', list.map((c) => ({ c, label: c.nom || 'Sans nom', sub: supLine(c) })), (it) => {
        const x = npcFromCharacter({ ...it.c, effets: [] }, weaponLevel); sc.npcs.push(x); scen.save(s); toast(`${x.nom} ajouté`); render();
      });
    }
    case 'sc-npc-edit': ui.npcEdit = { scene: sc.id, npc: key }; render(); return window.scrollTo(0, 0);
    case 'sc-npc-done': ui.npcEdit = null; render(); return window.scrollTo(0, 0);
    case 'sc-npc-dup': { const x = { ...JSON.parse(JSON.stringify(n)), id: newNpc().id, nom: n.nom + ' (copie)' }; sc.npcs.splice(sc.npcs.indexOf(n) + 1, 0, x); ui.npcEdit.npc = x.id; toast('PNJ dupliqué'); return save(); }
    case 'sc-npc-del':
      if (!(await confirmDlg('Supprimer', `Supprimer ${esc(n.nom)} ?`))) return;
      sc.npcs = sc.npcs.filter((x) => x.id !== n.id); ui.npcEdit = null; return save();
    case 'sc-w-add': {
      const items = R.ARMES.flatMap(([g, l]) => l.map(([nm, p, pu, q]) => ({ label: nm, sub: `${g} · préc. ${sgn(p)} · puiss. ${sgn(pu)}${q ? ' · ' + q : ''}`, p, pu, melee: R.MELEE_GROUPS.includes(g) })));
      return chooseList('Arme', items, (it) => { n.armes.push({ n: it.label, att: n.armes[0]?.att ?? 4, prec: it.p, puis: it.pu, melee: it.melee }); save(); });
    }
    case 'sc-w-free': n.armes.push({ n: 'Griffes', att: n.armes[0]?.att ?? 4, prec: 0, puis: 0, melee: true }); return save();
    case 'sc-w-del': n.armes.splice(+b.dataset.i, 1); return save();
    case 'sc-p-add': {
      const items = R.POUVOIRS.filter((p) => !p.multi).map((p) => ({ label: p.n, sub: [p.nat, p.act].filter(Boolean).join(' · ') }));
      return chooseList('Pouvoir', items, (it) => { n.pouvoirs.push({ n: it.label, r: 4 }); save(); });
    }
    case 'sc-p-del': n.pouvoirs.splice(+b.dataset.i, 1); return save();
    // ---- combat en cours ----
    case 'sc-live':
      if (!sc.live) startLive(sc);
      if (!s.impro && !sc.done && s.cur !== sc.id && !(await beginScene(s, sc.id))) return;
      ui.live = sc.id; localStorage.setItem('insmv.live', sc.id); ui.mjSec = 'combat'; localStorage.setItem('insmv.mjsec', 'combat'); scen.save(s); render(); return window.scrollTo(0, 0);
    case 'lv-back': ui.live = null; localStorage.removeItem('insmv.live'); render(); return window.scrollTo(0, 0);
    case 'lv-round': sc.live.round = Math.max(1, sc.live.round + +b.dataset.v); return save();
    case 'lv-end':
      if (s.impro) {
        if (!(await confirmDlg('Terminer le combat', 'Effacer ce combat improvisé (adversaires, PF, blessures, initiative) ? Les types ajoutés à ton bestiaire sont conservés.'))) return;
        s.scenes = s.scenes.filter((x) => x !== sc);
        if (!s.scenes.length) { scen.remove(s.id); ui.scenId = null; localStorage.removeItem('insmv.scen'); ui.live = null; localStorage.removeItem('insmv.live'); render(); return; }
      } else if (!(await confirmDlg('Terminer le combat', 'Effacer le suivi de ce combat (PF, blessures, initiative) ? Les PNJ préparés sont conservés et le combat pourra être relancé.'))) return;
      sc.live = null; ui.live = null; localStorage.removeItem('insmv.live'); return save();
    case 'lv-add':
      return chooseList(sc.live.units.length ? 'Renfort' : 'Adversaires', [
        { quick: true, label: 'PNJ rapide', sub: 'Ange, démon, psionique, héros païen, humain ou créature type' },
        ...sc.npcs.map((x) => ({ x, label: x.nom, sub: [x.source, 'déjà dans la scène'].filter(Boolean).join(' · ') })),
        ...typeItems((t) => sc.npcs.some((x) => x.typeId === t.id)),
      ], async (it) => {
        if (it.quick) { const p = await askQuickNpc(); if (!p) return; p.qty = 0; sc.npcs.push(p); it = { x: p, label: p.nom }; }
        if (it.book) it.t = scen.adoptBook(it.t);
        const q = await askQty(it.label); if (!q) return;
        let x = it.x;
        if (!x) { x = scen.instantiate(it.t.id, 0); x.qty = 0; sc.npcs.push(x); }
        const st = npcStats(x); const same = sc.live.units.filter((u) => u.npc === x.id).length;
        for (let k = 1; k <= q; k++) sc.live.units.push({ uid: newNpc().id, npc: x.id, label: `${x.nom} ${same + k}`, pf: st.pf, pp: st.pp, bl: [], out: false });
        x.qty = (+x.qty || 0) + (it.x && !it.quick ? 0 : q);
        save();
      });
  }
  if (['lv-init', 'lv-iadd', 'lv-igo', 'lv-iroll', 'lv-iset', 'lv-imove', 'lv-idel', 'lv-inext'].includes(act)) return sc?.live ? initAction(act, b, s, sc) : undefined;
  if (!act.startsWith('lv-') || !sc?.live) return;
  const { u, n: un, st, c } = liveCtx(s, sc, b.dataset.u); if (!u || !un) return;
  const i = +b.dataset.i;
  switch (act) {
    case 'lv-pf': u.pf = Math.min(st.pf, u.pf + +b.dataset.v); return save();
    case 'lv-pp': u.pp = Math.max(0, Math.min(st.pp, u.pp + +b.dataset.v)); return save();
    case 'lv-out': u.out = !u.out; return save();
    case 'lv-hit': return lvHit(s, sc, u, un);
    case 'lv-wclose': u.bl[i].ouverte = false; return save();
    case 'lv-wdel': { const w = u.bl.splice(i, 1)[0]; if (w?.ouverte) u.pf = Math.min(st.pf, u.pf + R.BLESSURES[w.g].pf); return save(); }
    case 'lv-attack': return npcAttack(u, un, un.armes[i]);
    case 'lv-roll': {
      const k = b.dataset.k;
      if (k === 'def') return openRoll({ label: `${u.label} — Défense`, r: un.def, char: c, kind: 'defense', after: (res) => `MR de défense <b>${res.mr}</b> à retrancher à celle de l'attaquant.` });
      return openRoll({ label: `${u.label} — ${R.caracName(c, b.dataset.key)}`, r: un.car[b.dataset.key], char: c });
    }
    case 'lv-pow': {
      const p = un.pouvoirs[i]; const d = R.powerDef(p.n) || {}; const par = d.parent ? R.powerDef(d.parent) : null; const cost = ppCostOf(d.act || par?.act);
      if (cost && st.pp) {
        if (u.pp < cost) toast(`${u.label} n'a plus assez de PP (${u.pp}/${cost})`);
        else { u.pp -= cost; scen.save(s); toast(`${p.n} : –${cost} PP (reste ${u.pp})`); }
      }
      if (!p.r) return render();
      const w = powWeapon(p); if (w) return attackRoll(c, w, c, null, `${u.label} — ${p.n}`);
      if (estMental(p)) return mentalRoll(c, p, { label: `${u.label} — ${p.n}`, char: c });
      return openRoll({ label: `${u.label} — ${p.n}`, r: p.r, char: c });
    }
  }
}

function mjCharById(id) { return table.characters().find((x) => x.id === id); }
const magNote = (w) => [w.mag?.tue && `Tueuse ${w.mag.tue} : contre ces cibles, la blessure est plus grave d'un cran ; en cas de mort subite, le test de Force devient très difficile.`,
  w.mag?.elem && `Élémentaire (${w.mag.elem}) : après une blessure grave ou pire, la cible subit au tour suivant une blessure un cran en dessous.`].filter(Boolean).map((x) => `<br><small>${esc(x)}</small>`).join('');
function attackRoll(c, w, char, extra, label) { // extra(res) : suite du résultat (lutte)
  const fo = effFo(c); const wf = weaponFx(c, w); const puis = (+w.puis || 0) + wf.puis;
  const levels = w.mag?.ind ? [['Arme', w.mag.ind], ['Toi', weaponLevel(c, w)]].sort((a, b) => a[1] - b[1]) : null; // arme indépendante : son talent ou le tien
  return openRoll({ levels, label: label || 'Attaque : ' + w.n, r: weaponLevel(c, w), prec: (+w.prec || 0) + wf.prec, char, opts: w.opts,
    hint: w.pow ? `${w.q ? w.q[0].toUpperCase() + w.q.slice(1) + '. ' : ''}Le défenseur fait ensuite son jet de Défense, sa MR est retranchée.` : '', kind: 'attaque', sits: weaponSits(w),
    fx: [...colFx(c), ...bonFx(c, ['att', w.talent]), ...(w.pow ? crucifixFx(c, R.powerDef(w.n)) : []),
      ...(w.n === 'Décharge électrique' ? [{ n: w.n, v: 2, si: 'arme métallique et longue en main' }] : []), ...[...wf.list, ...wf.force].map((f) => ({ n: f.n, txt: [f.prec ? `précision +${f.prec}` : '', f.puis ? `puissance +${f.puis}` : '', f.force ? `Force +${f.force} rang(s)` : ''].filter(Boolean).join(', ') }))], after: (res) => {
    const dmg = res.mr + puis + (w.melee ? fo : 0); const opt = w.opts?.find((o) => o.k === rollState?.opt);
    if (w.variable) return `Dommages selon la blessure que tu as subie : ${[['BL', 2], ['BG', 4], ['BF', 6]].map(([g, k]) => `${g} <b style="font-size:18px;color:#fff">${dmg + k}</b>`).join(' · ')}`;
    return `Dommages : <b style="font-size:20px;color:#fff">${dmg}</b> <span class="muted">(MR ${res.mr} + puissance ${sgn(puis)}${w.melee ? ' + Force ' + fo : ''})</span>${/multiple/i.test(w.q || '') ? '<br><small>Arme multiple : 2 coups sur un double, 3 sur un triple (+4 par coup supplémentaire)</small>' : ''}${opt ? `<br><small><b>${opt.n}</b> : ${opt.txt}.</small>` : ''}${magNote(w)}${extra ? extra(res) : ''}${char ? '' : suitesHtml(c, w, dmg)}`;
  } });
}
async function mjAction(act, b) {
  const key = b.dataset.key;
  try {
    if (act.startsWith('mj-adm-')) return await admMJ(act, b);
    if (act.startsWith('mj-chat-')) return await mjChatAct(act, b);
    switch (act) {
      case 'mj-enter': return enterMJ();
      case 'mj-alea-kind': ui.aleaKind = b.dataset.v; return render();
      case 'mj-alea-roll': {
        const t = TABLES_MJ.find((x) => x.id === key); if (!t) return;
        const v = rollTable(t, +(ui.aleaMod?.[t.id]) || 0);
        (ui.aleaRes ||= {})[t.id] = { v, row: tableRow(t, v) }; return render();
      }
      case 'mj-alea-note': {
        const t = TABLES_MJ.find((x) => x.id === key); const r = ui.aleaRes?.[key]; if (!t || !r) return;
        return memoDialog(newEntry({ kind: 'choix', txt: `${t.nom}${['liste', 'd26'].includes(t.de) ? '' : ` (${r.v})`} : ${r.row?.t || ''}` }));
      }
      case 'mj-cb-open': case 'mj-cb-impro': {
        let s = scen.get(b.dataset.sid); let sc = curScene(s, b.dataset.scene);
        if (act === 'mj-cb-impro') {
          s = scen.all().find((x) => x.impro);
          if (!s) { s = scen.create('Combats improvisés'); s.impro = true; s.scenes = []; s.resume = 'Combats lancés depuis l’onglet Combat sans préparation.'; }
          const d = new Date();
          sc = newScene(`Combat du ${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`);
          s.scenes.push(sc);
        }
        if (!sc) return;
        if (!sc.live) startLive(sc);
        if (!s.impro && !sc.done && s.cur !== sc.id && !(await beginScene(s, sc.id))) return;
        scen.save(s);
        ui.scenId = s.id; ui.live = sc.id; ui.npcEdit = null; localStorage.setItem('insmv.scen', s.id); localStorage.setItem('insmv.live', sc.id);
        render(); return window.scrollTo(0, 0);
      }
      case 'mj-sec': ui.mjSec = b.dataset.v; ui.npcEdit = null; localStorage.setItem('insmv.mjsec', ui.mjSec); render(); return window.scrollTo(0, 0);
      case 'mj-jr': ui.mjJr = b.dataset.v; ui.jSearch = ''; localStorage.setItem('insmv.mjjr', ui.mjJr); return render();
      case 'mj-cloud': return cloudDialog();
      case 'mj-exit': ui.screen = 'perso'; localStorage.setItem('insmv.screen', 'perso'); return render();
      case 'mj-lock': mjLock.lock(); ui.screen = 'perso'; localStorage.setItem('insmv.screen', 'perso'); toast('Mode MJ verrouillé sur cet appareil'); return render();
      case 'mj-create': {
        const name = document.getElementById('mj-name').value.trim();
        if (!name) return toast('Donne un nom à la table');
        const id = await table.create(name);
        toast(`Table créée : code ${id}`); return render();
      }
      case 'mj-add': { const n = await table.add(document.getElementById('mj-code').value); toast(`Table « ${n} » ajoutée`); return render(); }
      case 'mj-open': ui.mjTab = 'vue'; ui.mjChar = null; table.open(key); return render();
      case 'mj-forget': if (await confirmDlg('Oublier la table', 'Retirer cette table de cet appareil ? (Les fiches partagées ne sont pas effacées.)')) table.forget(key); return render();
      case 'mj-close': table.close(); return render();
      case 'mj-retry': table.open(table.openId); return render();
      case 'mj-copy': {
        const code = table.current?.id; if (!code) return;
        try { await navigator.clipboard.writeText(code); toast('Code copié'); } catch { toast('Code : ' + code); }
        return;
      }
      case 'mj-link': {
        const code = table.current?.id; if (!code) return;
        try { await navigator.clipboard.writeText(tableLink(code)); toast('Lien d’invitation copié'); } catch { dialog('Lien d’invitation', `<input class="inp" readonly value="${esc(tableLink(code))}">`); }
        return;
      }
      case 'mj-crea': return creaDialog();
      case 'mj-infil': return infilDialog();
      case 'mj-tab': ui.mjTab = b.dataset.v; render(); return window.scrollTo(0, 0);
      case 'mj-vie-note': return memoDialog(newEntry({ kind: 'choix', txt: 'Vie privée : ' + (VIE_HOOKS[key] || ''), pjs: (b.dataset.pjs || '').split('|').filter(Boolean) }));
      case 'mj-char': ui.mjChar = key; ui.mjTab = 'fiche'; render(); return window.scrollTo(0, 0);
      case 'mj-roll': {
        const x = mjCharById(b.dataset.id); if (!x) return;
        const c = x.c; const k = b.dataset.k;
        if (k === 'car') return openRoll({ label: `${c.nom} — ${R.caracName(c, key)}`, r: carJ(c, key), char: c, fx: bonFx(c, ['car:' + key]) });
        if (k === 'pow') { const p = c.pouvoirs[+key]; const w = powWeapon(p); if (w) return attackRoll(c, w, c, null, `${c.nom} — ${p.n}`); if (estMental(p)) return mentalRoll(c, p, { label: `${c.nom} — ${p.n}`, char: c }); return openRoll({ label: `${c.nom} — ${p.n}`, r: p.r, char: c }); }
        const T = c.tal[key];
        const levels = T?.spe ? [['Général', talJ(c, key)], [T.spe, speJ(c, key)]] : null;
        return openRoll({ label: `${c.nom} — ${key}`, r: talJ(c, key), levels, char: c, fx: talRollFx(c, key), kind: key === 'Défense' ? 'defense' : undefined });
      }
      case 'mj-serv': { const x = mjCharById(b.dataset.id); if (x) servDialog(x.c, structuredClone(x.c.servants[+b.dataset.i]), true); return; }
      case 'mj-attack': { const x = mjCharById(b.dataset.id); if (x) return attackRoll(x.c, b.dataset.v ? natWeapon(b.dataset.v, x.c) : x.c.armes[+key], x.c); return; }
      case 'mj-kick': {
        const x = mjCharById(key);
        if (!(await confirmDlg('Retirer', `Retirer la fiche de ${esc(x?.c.nom || '?')} de la table ? Le joueur pourra la partager à nouveau.`))) return;
        await table.kick(key); ui.mjTab = 'vue'; ui.mjChar = null; return render();
      }
    }
  } catch (e) { toast(errText(e)); }
}
async function tableAction(act, b, c) {
  try {
    if (act === 'table-share') {
      const code = document.getElementById('table-code').value;
      const name = await table.share(c, code);
      store.save(); render(); return toast(`Fiche partagée avec « ${name} »`);
    }
    if (act === 'table-push') { await table.push(c); store.save(); render(); return toast('Fiche envoyée au MJ'); }
    if (act === 'table-stop') {
      if (!(await confirmDlg('Arrêter le partage', 'Le MJ ne verra plus cette fiche. Continuer ?'))) return;
      await table.unshare(c); store.save(); return render();
    }
    if (act === 'table-private') { c.notesPrivees = b.checked; store.save(); table.schedule(c, () => store.save()); }
  } catch (e) { c.tableErr = errText(e); toast(errText(e)); render(); }
}
table.onChange(() => {
  if (ui.screen === 'mj' && dlg.open) notifPoll(); // sonne ; le bandeau attend la fermeture de la fenêtre
  if (ui.screen !== 'mj' || dlg.open) return;
  const a = document.activeElement;
  if (a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') && $app.contains(a)) { renderLater = true; chatPatch(); notifPoll(); return; } // ne pas interrompre une saisie
  render();
});

// ================= Journal de campagne (repris du Grimoire Dragonbane, sans carte ni croquis) =================
// Personnel (c.jrnl) tant que le personnage n'est pas à une table ; sinon partagé dans le document de la table
// (state.journal, state.npcs, state.lieux, historique state.jlog) : joueurs et MJ le voient et le complètent.
const jw = { id: null, state: null, stop: null, err: '' }; // table suivie par le joueur pour son journal
let renderLater = false; // mise à jour reçue pendant une saisie : affichée dès qu'on quitte le champ
const typingIn = (root) => { const a = document.activeElement; return !!a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && root.contains(a); };
function jWatch(id) {
  if (jw.id === id) return;
  jw.stop?.(); Object.assign(jw, { id, state: null, stop: null, err: '', adm: '' });
  if (!id) return;
  store.connectedUser().then((u) => {
    if (jw.id !== id) return;
    if (!u) { jw.err = 'Non connecté'; jRefresh(); return; }
    jw.stop = cloud.watchTable(id, (t) => { if (jw.id !== id) return; jw.state = t.state; jw.err = ''; const k = JSON.stringify(t.state.adm || null); if (k !== jw.adm) { jw.adm = k; admReceive(); if (ui.tab === 'carnet') jRefresh(); if (ui.screen === 'perso') notifPoll(); } if (ui.tab === 'journal') jRefresh(); }, (e) => { jw.err = errText(e); jRefresh(); });
  }).catch((e) => { jw.err = errText(e); jRefresh(); });
}
function jRefresh() {
  if (ui.screen !== 'perso' || !['journal', 'carnet'].includes(ui.tab)) return;
  if (dlg.open || typingIn($app)) { renderLater = true; chatPatch(); return; }
  render();
}
function renderIfLater() {
  setTimeout(() => { if (renderLater && !dlg.open && !typingIn($app)) { renderLater = false; render(); } }, 250);
}
// Contexte : journal personnel, journal de la table du personnage (joueur) ou de la table ouverte (MJ)
function jCtx() {
  if (ui.screen === 'mj') {
    const id = store.configured ? table.openId : null;
    if (!id) return { none: true };
    const t = table.current;
    return { shared: true, mj: true, id, name: t?.name || id, s: t?.state || null, err: table.error };
  }
  const c = C(); if (!c) return { none: true };
  if (c.table && store.configured) {
    jWatch(c.table);
    return { shared: true, id: c.table, name: c.tableName || c.table, s: jw.id === c.table ? jw.state : null, err: jw.err };
  }
  jWatch(null);
  c.jrnl ||= emptyJournal();
  return { shared: false, s: c.jrnl };
}
const J = () => { const s = jCtx().s; if (s) { s.journal ||= []; s.npcs ||= []; s.lieux ||= []; } return s; };
const jBy = () => (ui.screen === 'mj' ? 'MJ' : (C()?.nom || cloud.user()?.displayName || 'Joueur'));
// Toute modification passe par ici : appliquée tout de suite sur l'écran, puis envoyée à la table (transaction)
function jApply(op, rerender = true) {
  const x = jCtx();
  if (!x.s) { toast(x.err || 'Journal de la table en cours de chargement…'); return false; }
  if (x.shared) op = { ...op, by: jBy(), at: Date.now() };
  try { const r = applyJournalOp(x.s, structuredClone(op)); if (x.shared) logJournal(x.s, r, op); } catch (e) { toast(e.message); return false; }
  if (!x.shared) { commit(rerender); return true; }
  cloud.updateTable(x.id, (st) => {
    try { const r = applyJournalOp(st, structuredClone(op)); if (!r.changed) return false; logJournal(st, r, op); } catch (e) { if (e.invalid) return false; throw e; }
  }).catch((e) => toast('Journal non envoyé : ' + errText(e)));
  if (rerender) render();
  return true;
}
// Les images restent petites : le document de la table (ou de la fiche) ne doit pas dépasser 1 Mo
function jRoomForImage() {
  const x = jCtx(); const size = JSON.stringify(x.shared ? x.s : C()).length;
  return size < 800000;
}
const jEd = (o, f) => (jCtx().shared && o?.ed?.[f] ? `<small class="jr-ed" title="Dernière modification">✎ ${esc(o.ed[f].by)} · ${ago(o.ed[f].at)}</small>` : '');
const jField = (sid, f, val, attrs = '', area = false) => (area ? `<textarea data-jf="${sid}|${f}" ${attrs}>${esc(val || '')}</textarea>` : `<input data-jf="${sid}|${f}" value="${esc(val || '')}" ${attrs}>`);
const jDay = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const todayISO = () => new Date().toISOString().slice(0, 10);
// Notes secrètes (k : s session, n PNJ, l lieu). Joueur : dans sa fiche (c.secret), jamais dans le journal
// partagé ; elles partent avec sa fiche vers la table, où seul le MJ les affiche. MJ : sur son appareil (table.jNote).
const jIsPlayerShared = () => ui.screen !== 'mj' && !!jCtx().shared;
const mySecret = (k, id) => (jIsPlayerShared() ? C()?.secret?.[k]?.[id] || '' : '');
function setMySecret(k, id, v) {
  const c = C(); if (!c) return;
  c.secret ||= {}; c.secret[k] ||= {};
  if (v) c.secret[k][id] = v; else delete c.secret[k][id];
  commit(false); // repart vers la table avec la fiche
}
const mjNote = (k, id) => (ui.screen === 'mj' && table.openId ? table.jNote(k, id) : '');
const pjSecrets = (k, id) => (ui.screen === 'mj' ? table.characters().map((x) => [x.c.nom || x.player, x.c.secret?.[k]?.[id]]).filter(([, t]) => t) : []);
const secretText = (k, id) => [mySecret(k, id), mjNote(k, id), ...pjSecrets(k, id).map(([, t]) => t)].join(' ');
// Lignes affichées sur les cartes PNJ et lieux
const secretLines = (k, id) => `${mySecret(k, id) ? `<p class="small jr-secret">🔒 ${esc(mySecret(k, id))}</p>` : ''}${mjNote(k, id) ? `<p class="small jr-secret mj">👑 ${esc(mjNote(k, id))}</p>` : ''}${pjSecrets(k, id).map(([n, t]) => `<p class="small jr-secret">🔒 <b>${esc(n)}</b> : ${esc(t)}</p>`).join('')}`;
// Champs de saisie : notes secrètes du joueur ou notes du MJ, et (MJ) celles des joueurs en lecture
function secretFields(k, id, dlgMode = false) {
  const attr = (kind) => (dlgMode ? `name="${kind}"` : `data-${kind === 'secret' ? 'js' : 'jm'}="${k}|${id || ''}"`);
  if (jIsPlayerShared()) return `<div class="field jr-secret-f"><label>🔒 Mes notes secrètes <small>visibles par toi et le MJ</small></label><textarea ${attr('secret')} rows="3" placeholder="Ce que tu gardes pour toi : soupçons, plans, secrets de ton personnage…">${esc(id ? mySecret(k, id) : '')}</textarea></div>`;
  if (ui.screen === 'mj' && table.openId) {
    const pj = id ? pjSecrets(k, id) : [];
    return `<div class="field jr-secret-f mj"><label>👑 Notes du MJ <small>sur cet appareil, jamais montrées aux joueurs</small></label><textarea ${attr('mjnote')} rows="3" placeholder="Ce que les joueurs ignorent…">${esc(id ? mjNote(k, id) : '')}</textarea></div>
      ${pj.length ? `<div class="jr-pj-secrets"><small class="muted">🔒 Notes secrètes des joueurs</small>${pj.map(([n, t]) => `<p class="small"><b>${esc(n)}</b> : ${esc(t)}</p>`).join('')}</div>` : ''}`;
  }
  return '';
}
// Enregistrement depuis une fiche PNJ ou lieu (les champs portent name="secret" / name="mjnote")
function saveSecretFields(k, id, vals) {
  if (vals.secret != null && vals.secret !== mySecret(k, id)) setMySecret(k, id, vals.secret);
  if (vals.mjnote != null) table.setJNote(k, id, vals.mjnote);
}

// PNJ : registre du journal (j.npcs), reliés aux sessions (session.npcIds) et aux lieux (lieu.npcIds)
const NPC_ATT = { allie: ['Allié', 'good'], neutre: ['Neutre', ''], hostile: ['Hostile', 'bad'], inconnu: ['Inconnu', 'unk'] };
const NPC_NAT = { inconnu: 'Nature inconnue', humain: 'Humain', ange: 'Ange', demon: 'Démon', tiers: 'Troisième Force' };
const npcOf = (j, id) => j.npcs.find((n) => n.id === id);
const npcName = (n) => `${n.dead ? '💀 ' : ''}${esc(n.name)}`;
const npcSessions = (j, id) => j.journal.filter((s) => (s.npcIds || []).includes(id)).sort((a, b) => a.n - b.n);
const npcPlaces = (j, id) => j.lieux.filter((l) => (l.npcIds || []).includes(id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const deathLine = (j, n) => { const x = n.deathSid ? j.journal.find((y) => y.id === n.deathSid) : null; return `💀 Mort${x ? ` (session ${x.n})` : ''}${n.deathNote ? ` : ${esc(n.deathNote)}` : ''}`; };
const npcFace = (n, cls = '') => (n.img ? `<span class="jr-face ${cls}" style="background-image:url('${n.img}')"></span>`
  : `<span class="jr-face ${cls} initial">${CAMP_ICO[n.nature] ? campIco(n.nature) : esc((n.name || '?').trim().charAt(0).toUpperCase())}</span>`);
// Lieux importants : registre du journal (j.lieux), reliés aux sessions (session.placeIds)
const PLACE_KINDS = { ville: ['Ville', '🏙️'], quartier: ['Quartier, rue', '🏘️'], bar: ['Bar, boîte, restaurant', '🍸'], entreprise: ['Bureau, commerce', '🏢'], domicile: ['Domicile', '🏠'], planque: ['Planque, repaire', '🗝️'], saint: ['Église, lieu saint', '⛪'], public: ['Lieu public', '🏛️'], nature: ['Nature', '🌲'], autre: ['Autre', '📍'] };
const placeKind = (l) => PLACE_KINDS[l.kind] || PLACE_KINDS.autre;
const placeOf = (j, id) => j.lieux.find((l) => l.id === id);
const placeSessions = (j, id) => j.journal.filter((s) => (s.placeIds || []).includes(id)).sort((a, b) => a.n - b.n);
const placeChip = (l) => `<button class="jr-chip" data-act="j-place-open" data-id="${l.id}">${placeKind(l)[1]} ${esc(l.name)}</button>`;
const sesChips = (list) => list.map((s) => `<button class="jr-chip" data-act="j-go" data-id="${s.id}" title="${esc(s.title || '')}">S${s.n}</button>`).join('');
const sessionText = (s, j) => [s.title, s.summary, s.npcs, s.places, s.loot, ...(s.todos || []).map((t) => t.t), ...(s.npcIds || []).map((id) => npcOf(j, id)?.name), ...(s.placeIds || []).map((id) => placeOf(j, id)?.name)].join(' ');

function npcCards(j) {
  if (!j.npcs.length) return '<div class="empty">Aucun PNJ pour l’instant. Crée-les ici ou depuis une session (« PNJ rencontrés »).</div>';
  return `<div class="jr-cards">${[...j.npcs].sort((a, b) => !!a.dead - !!b.dead || a.name.localeCompare(b.name, 'fr')).map((n) => {
    const [att, cls] = NPC_ATT[n.attitude] || NPC_ATT.inconnu;
    const seen = npcSessions(j, n.id); const at = npcPlaces(j, n.id);
    return `<article class="jr-card ${n.dead ? 'dead' : ''}" data-search="${esc(norm([n.name, n.role, NPC_NAT[n.nature], n.place, n.notes, n.dead ? 'mort' : '', n.deathNote, secretText('n', n.id), ...at.map((l) => l.name)].join(' ')))}">
      <button class="jr-card-main" data-act="j-npc-open" data-id="${n.id}">
        ${npcFace(n)}
        <span class="jr-txt"><b>${npcName(n)}</b><small>${esc([n.role, n.nature && n.nature !== 'inconnu' ? NPC_NAT[n.nature] : ''].filter(Boolean).join(' · '))}</small></span>
        ${n.dead ? '<span class="jr-att dead">Mort</span>' : `<span class="jr-att ${cls}">${att}</span>`}
      </button>
      ${n.dead ? `<p class="small jr-death">${deathLine(j, n)}</p>` : ''}
      ${at.length ? `<div class="jr-seen"><small class="muted">Se trouve à :</small>${at.map(placeChip).join('')}</div>` : ''}
      ${n.place ? `<p class="small">📍 ${esc(n.place)}</p>` : ''}
      ${n.notes ? `<p class="small jr-notes">${esc(n.notes)}</p>` : ''}
      ${secretLines('n', n.id)}
      ${jEd(n, 'fiche')}
      ${seen.length ? `<div class="jr-seen"><small class="muted">Rencontré :</small>${sesChips(seen)}</div>` : ''}
    </article>`;
  }).join('')}</div>`;
}
function placeCards(j) {
  if (!j.lieux.length) return '<div class="empty">Aucun lieu pour l’instant. Crée-les ici ou depuis une session (« Lieux visités »).</div>';
  return `<div class="jr-cards">${[...j.lieux].sort((a, b) => !!a.done - !!b.done || a.name.localeCompare(b.name, 'fr')).map((l) => {
    const [kind, ico] = placeKind(l);
    const seen = placeSessions(j, l.id);
    const npcs = (l.npcIds || []).map((id) => npcOf(j, id)).filter(Boolean);
    return `<article class="jr-card ${l.done ? 'done' : ''}" data-search="${esc(norm([l.name, kind, l.where, l.notes, secretText('l', l.id), ...npcs.map((n) => n.name)].join(' ')))}">
      ${l.done ? '<span class="jr-done">✓ Terminé</span>' : ''}
      <button class="jr-card-main" data-act="j-place-open" data-id="${l.id}">
        ${l.img ? `<span class="jr-place-img" style="background-image:url('${l.img}')"></span>` : ''}
        <span class="jr-txt"><b>${ico} ${esc(l.name)}</b><small>${esc(kind)}${l.where ? ` · ${esc(l.where)}` : ''}</small></span>
      </button>
      ${l.notes ? `<p class="small jr-notes">${esc(l.notes)}</p>` : ''}
      ${secretLines('l', l.id)}
      ${jEd(l, 'fiche')}
      ${npcs.length ? `<div class="jr-seen"><small class="muted">PNJ sur place :</small>${npcs.map((n) => `<button class="jr-chip ${n.dead ? 'dead' : ''}" data-act="j-npc-open" data-id="${n.id}">${npcName(n)}</button>`).join('')}</div>` : ''}
      ${seen.length ? `<div class="jr-seen"><small class="muted">Visité :</small>${sesChips(seen)}</div>` : ''}
    </article>`;
  }).join('')}</div>`;
}
// Colonne « photo » des fiches PNJ et lieu : image, ou bouton pour en choisir une
const jPhotoCol = (img, place) => `<div class="jr-photo-col">
    <button type="button" class="jr-photo ${place ? 'place' : ''}" id="jd-photo" title="${img ? 'Voir en grand' : 'Ajouter une image'}">${img ? `<img src="${img}" alt="">` : `${icon('image')}<small>Image</small>`}</button>
    <div class="row" style="justify-content:center;gap:4px">${canCamera() ? `<button type="button" class="btn sm" id="jd-cam" title="Prendre une photo">${icon('camera')}</button>` : ''}<button type="button" class="btn sm" id="jd-file" title="Choisir une image">${icon('plus')}</button></div>
  </div>`;
// Branche les boutons d'image d'une fiche ; renvoie () => nouvelle image (ou undefined)
function jPhotoWire(img, maxW, maxH, maxLen) {
  let fresh;
  const box = dlg.querySelector('#jd-photo');
  const pick = (camera) => chooseImage(camera, async (file) => {
    if (!jRoomForImage()) return toast(jCtx().shared ? 'Le document de la table est plein : image refusée' : 'Fiche trop lourde : image refusée');
    try { fresh = await readPortrait(file, maxW, maxH, maxLen); box.innerHTML = `<img src="${fresh}" alt="">`; } catch (e) { toast(e.message || 'Image illisible'); }
  });
  dlg.querySelector('#jd-file').onclick = () => pick(false);
  const cam = dlg.querySelector('#jd-cam'); if (cam) cam.onclick = () => pick(true);
  box.onclick = () => { if (!(fresh || img)) return pick(canCamera()); box.classList.toggle('big'); };
  return () => fresh;
}
// Fiche d'un PNJ (création si npc est null ; linkTo : session à laquelle le relier)
function npcDialog(npc, linkTo = null) {
  const j = J(); if (!j) return;
  const isNew = !npc; const sh = jCtx().shared;
  const cur = npc ? { ...npc } : { name: '', role: '', nature: 'inconnu', place: '', attitude: 'inconnu', notes: '' };
  const seen = npc ? npcSessions(j, npc.id) : [];
  const sesOpts = [['', '—'], ...[...j.journal].sort((a, b) => b.n - a.n).map((x) => [x.id, `Session ${x.n}${x.title ? ` — ${x.title}` : ''}`])];
  dialog(isNew ? 'Nouveau PNJ' : esc(cur.name), `<div class="jr-dlg-top">${jPhotoCol(cur.img, false)}
      <div class="grid" style="flex:1">${F.text('name', 'Nom', cur.name, '', 'placeholder="Ex. Inspecteur Lemoine"')}${F.text('role', 'Rôle, métier', cur.role, '', 'placeholder="Ex. Flic de la brigade des mœurs"')}</div></div>
    <div class="grid g2" style="margin-top:8px">
      ${F.select('nature', 'Nature', cur.nature || 'inconnu', Object.entries(NPC_NAT))}
      ${F.select('attitude', 'Attitude envers les PJ', cur.attitude || 'inconnu', Object.entries(NPC_ATT).map(([k, [l]]) => [k, l]))}
      ${F.text('place', j.lieux.length ? 'Où le trouver (précision)' : 'Où le trouver', cur.place, 'full', 'placeholder="Ex. Commissariat du 18e"')}
      ${F.area('notes', sh ? 'Notes (partagées avec la table)' : 'Notes', cur.notes)}
      <div class="full">${secretFields('n', npc?.id, true)}</div>
    </div>
    ${j.lieux.length ? `<p class="small" style="margin-bottom:2px"><b>Se trouve à</b> <span class="muted">(lieux du journal)</span></p><div class="annexes" style="margin-top:0">${[...j.lieux].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((l) => `<label class="chk"><input type="checkbox" name="pl" value="${l.id}" ${npc && (l.npcIds || []).includes(npc.id) ? 'checked' : ''}> ${placeKind(l)[1]} ${esc(l.name)}</label>`).join('')}</div>` : ''}
    ${seen.length ? `<p class="small muted">Rencontré : ${seen.map((s) => `session ${s.n}${s.title ? ` (${esc(s.title)})` : ''}`).join(', ')}</p>` : ''}
    ${npc ? `<label class="chk"><input type="checkbox" name="dead" ${cur.dead ? 'checked' : ''}> 💀 <b>Mort</b> (ou renvoyé au Paradis / en Enfer)</label>
      <div class="grid g2 jr-death-f" ${cur.dead ? '' : 'hidden'}>${F.text('deathNote', 'Comment, par qui', cur.deathNote || '', '', 'placeholder="Ex. Désincarné par Kevin"')}${F.select('deathSid', 'Pendant la session', cur.dead ? cur.deathSid || '' : (ui.jSession || sesOpts[1]?.[0] || ''), sesOpts)}</div>` : ''}
    ${cur.img ? '<label class="chk"><input type="checkbox" name="noimg"> Retirer l’image</label>' : ''}`,
  `${isNew ? '' : `<button class="btn danger" id="jd-del">${icon('trash')}</button><span class="spacer"></span>`}<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="jd-ok">Enregistrer</button>`);
  const g = (n) => dlg.querySelector(`[name=${n}]`);
  if (isNew) g('name').focus();
  const fresh = jPhotoWire(cur.img, 240, 320, 30000);
  if (g('dead')) g('dead').onchange = () => { dlg.querySelector('.jr-death-f').hidden = !g('dead').checked; };
  dlg.querySelector('#jd-ok').onclick = () => {
    const name = g('name').value.trim(); if (!name) return toast('Donne un nom au PNJ');
    const v = { name, role: g('role').value.trim(), nature: g('nature').value, place: g('place').value.trim(), attitude: g('attitude').value, notes: g('notes').value.trim() };
    if (g('noimg')?.checked) v.img = ''; else if (fresh()) v.img = fresh();
    const nid = npc?.id || jUid();
    const sec = { secret: g('secret')?.value.trim() ?? null, mjnote: g('mjnote')?.value.trim() ?? null };
    closeDlg();
    if (isNew) jApply({ t: 'j:npcAdd', npc: { id: nid, ...v }, sid: linkTo }, false);
    else if (Object.keys(v).some((k) => (cur[k] || '') !== v[k])) jApply({ t: 'j:npcSet', nid, v }, false);
    if (npc && g('dead')) {
      const d = { dead: g('dead').checked, note: g('dead').checked ? g('deathNote').value.trim() : '', sid: g('dead').checked ? g('deathSid').value : '' };
      if (d.dead !== !!cur.dead || (d.dead && (d.note !== (cur.deathNote || '') || d.sid !== (cur.deathSid || '')))) jApply({ t: 'j:npcDeath', nid, ...d }, false);
    }
    // Lieux cochés : une opération par changement (même nom déjà connu : le PNJ existant a été repris)
    const jj = J(); const real = npcOf(jj, nid) || jj.npcs.find((x) => norm(x.name) === norm(name));
    const on = new Set([...dlg.querySelectorAll('[name=pl]:checked')].map((x) => x.value));
    saveSecretFields('n', real?.id || nid, sec);
    if (real) for (const l of jj.lieux) if (dlg.querySelector(`[name=pl][value="${l.id}"]`) && on.has(l.id) !== (l.npcIds || []).includes(real.id)) jApply({ t: 'j:npcPlace', nid: real.id, pid: l.id, on: on.has(l.id) }, false);
    render();
  };
  const del = dlg.querySelector('#jd-del');
  if (del) del.onclick = async () => { closeDlg(); if (await confirmDlg('Supprimer le PNJ', `Supprimer la fiche de ${esc(npc.name)} ? Il sera retiré des sessions et des lieux où il apparaît.${sh ? ' Pour toute la table.' : ''}`)) jApply({ t: 'j:npcDel', nid: npc.id }); };
}
function placeDialog(lieu, linkTo = null) {
  const j = J(); if (!j) return;
  const isNew = !lieu; const sh = jCtx().shared;
  const cur = lieu ? { ...lieu } : { name: '', kind: 'autre', where: '', notes: '', npcIds: [] };
  const seen = lieu ? placeSessions(j, lieu.id) : [];
  dialog(isNew ? 'Nouveau lieu' : esc(cur.name), `<div class="jr-dlg-top">${jPhotoCol(cur.img, true)}
      <div class="grid" style="flex:1">${F.text('name', 'Nom', cur.name, '', 'placeholder="Ex. Le Paradis Latin"')}${F.select('kind', 'Type', cur.kind, Object.entries(PLACE_KINDS).map(([k, [l, i]]) => [k, `${i} ${l}`]))}</div></div>
    <div class="grid" style="margin-top:8px">
      ${F.text('where', 'Où, comment y aller', cur.where, '', 'placeholder="Ex. Paris 5e, derrière la Contrescarpe"')}
      ${F.area('notes', sh ? 'Notes (partagées avec la table)' : 'Notes', cur.notes)}
      ${secretFields('l', lieu?.id, true)}
    </div>
    ${j.npcs.length ? `<p class="small" style="margin-bottom:2px"><b>PNJ sur place</b></p><div class="annexes" style="margin-top:0">${[...j.npcs].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((n) => `<label class="chk"><input type="checkbox" name="npc" value="${n.id}" ${(cur.npcIds || []).includes(n.id) ? 'checked' : ''}> ${npcName(n)}</label>`).join('')}</div>` : ''}
    <label class="chk"><input type="checkbox" name="done" ${cur.done ? 'checked' : ''}> ✓ Lieu terminé : plus rien à y faire</label>
    ${seen.length ? `<p class="small muted">Visité : ${seen.map((s) => `session ${s.n}${s.title ? ` (${esc(s.title)})` : ''}`).join(', ')}</p>` : ''}
    ${cur.img ? '<label class="chk"><input type="checkbox" name="noimg"> Retirer l’image</label>' : ''}`,
  `${isNew ? '' : `<button class="btn danger" id="jd-del">${icon('trash')}</button><span class="spacer"></span>`}<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="jd-ok">Enregistrer</button>`);
  const g = (n) => dlg.querySelector(`[name=${n}]`);
  if (isNew) g('name').focus();
  const fresh = jPhotoWire(cur.img, 600, 600, 60000); // un plan doit rester lisible
  dlg.querySelector('#jd-ok').onclick = () => {
    const name = g('name').value.trim(); if (!name) return toast('Donne un nom au lieu');
    const v = { name, kind: g('kind').value, where: g('where').value.trim(), notes: g('notes').value.trim(), npcIds: [...dlg.querySelectorAll('[name=npc]:checked')].map((x) => x.value), done: g('done').checked };
    if (g('noimg')?.checked) v.img = ''; else if (fresh()) v.img = fresh();
    const sec = { secret: g('secret')?.value.trim() ?? null, mjnote: g('mjnote')?.value.trim() ?? null };
    closeDlg();
    const pid = lieu?.id || jUid();
    if (isNew) jApply({ t: 'j:placeAdd', place: { id: pid, ...v }, sid: linkTo }, false);
    else jApply({ t: 'j:placeSet', pid, v }, false);
    const jj = J(); const real = placeOf(jj, pid) || jj.lieux.find((x) => norm(x.name) === norm(name));
    saveSecretFields('l', real?.id || pid, sec);
    render();
  };
  const del = dlg.querySelector('#jd-del');
  if (del) del.onclick = async () => { closeDlg(); if (await confirmDlg('Supprimer le lieu', `Supprimer la fiche de ${esc(lieu.name)} ? Il sera retiré des sessions où il apparaît.${sh ? ' Pour toute la table.' : ''}`)) jApply({ t: 'j:placeDel', pid: lieu.id }); };
}
const HIST_CATS = [['', 'Tout'], ['session', 'Sessions'], ['piste', 'Pistes'], ['pnj', 'PNJ'], ['lieu', 'Lieux']];
function renderJournal() {
  const x = jCtx();
  if (x.none) return `<section class="card"><h2>Journal de campagne</h2><p style="margin:0">Ouvre une table (onglet Joueurs) pour voir et compléter le journal de campagne partagé avec les joueurs : sessions, pistes, PNJ et lieux.</p></section>`;
  if (!x.s) return `<section class="card"><h2>Journal de campagne</h2><p class="muted" style="margin:0">${x.err ? `${esc(x.err)}. Le journal de la table « ${esc(x.name)} » est partagé en ligne : connecte-toi (nuage en haut de l’écran).` : `Chargement du journal de la table « ${esc(x.name)} »…`}</p></section>`;
  const j = J(); const list = j.journal; const c = C();
  const view = ['sessions', 'npcs', 'lieux', 'hist', 'docs'].includes(ui.jView) && (!['hist', 'docs'].includes(ui.jView) || x.shared) && (ui.jView !== 'docs' || !x.mj) ? ui.jView : 'sessions';
  // Journal personnel tenu avant de rejoindre la table : proposé au versement
  const mine = x.shared && !x.mj && c?.jrnl ? { s: c.jrnl.journal.filter((s) => !list.some((y) => y.id === s.id)).length, n: c.jrnl.npcs.filter((n) => !j.npcs.some((y) => y.id === n.id)).length + c.jrnl.lieux.filter((l) => !j.lieux.some((y) => y.id === l.id)).length } : null;
  const shareInfo = x.shared ? `<p class="small jr-shared">${icon('user')} Journal partagé avec la table « ${esc(x.name)} » : ${x.mj ? 'les joueurs le voient et le complètent aussi.' : 'les autres joueurs et le MJ le voient et le complètent.'}</p>
      ${mine && (mine.s || mine.n) && !(c.jImportHide || []).includes(x.id) ? `<p class="small jr-import">${icon('upload')} <a href="#" data-act="j-import">Verser mon journal perso</a> <span class="muted">(${mine.s} session(s), ${mine.n} fiche(s))</span> <button class="btn sm ghost" data-act="j-import-hide">Ne plus proposer</button></p>` : ''}`
    : '';
  const jAide = x.shared ? '' : rappel('jperso', `Journal personnel de ${esc(c?.nom || 'ce personnage')}, gardé dans sa fiche. Quand il rejoint une table, c’est le journal de la table qui s’affiche, partagé avec les autres joueurs et le MJ.`, 'Aide');
  const tabs = `<div class="seg jr-tabs">${[['sessions', `Sessions (${list.length})`], ['npcs', `PNJ (${j.npcs.length})`], ['lieux', `Lieux (${j.lieux.length})`], ...(x.shared && !x.mj ? [['docs', `📜 Documents (${dw.list.length})`]] : []), ...(x.shared ? [['hist', 'Historique']] : [])].map(([k, l]) => `<button class="${view === k ? 'on' : ''}" data-act="j-view" data-v="${k}">${l}</button>`).join('')}</div>`;
  const side = (extra) => `<section class="card jr-side"><h2>Journal de campagne</h2>${shareInfo}${tabs}${extra}${jAide}</section>`;
  const search = (ph) => `<input class="inp jr-q" id="jr-q" type="search" placeholder="${ph}" value="${esc(ui.jSearch || '')}">`;
  if (view === 'docs') {
    return `<div class="jr-grid">${side(`${search('Rechercher un document…')}${rappel('jdocs', `Les lettres, photos et plans que le MJ t’a montrés. Toi seul (et le MJ) peux les voir.`, 'Aide')}`)}
      <section class="card"><h2>Documents reçus</h2>${renderDocsReceived()}<p class="empty jr-none" hidden>Rien ne correspond.</p></section></div>`;
  }
  if (view === 'hist') {
    const f = ui.jHistF || '';
    const log = [...(j.jlog || [])].reverse().filter((e) => !f || e.cat === f);
    return `<div class="jr-grid">${side(`${rappel('jhist', `Qui a modifié quoi dans le journal de la table (les 300 dernières modifications).`, 'Aide')}`)}
      <section class="card"><h2>Historique</h2>
        <div class="seg" style="margin-bottom:8px">${HIST_CATS.map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="j-hist-f" data-v="${k}">${l}</button>`).join('')}</div>
        ${log.length ? `<div class="jr-hist">${log.map((e) => `<div><span>${esc(e.text)}</span><small class="muted">${esc(e.by || '?')} · ${ago(e.at)}</small></div>`).join('')}</div>` : '<div class="empty">Rien pour l’instant</div>'}
      </section></div>`;
  }
  if (view === 'npcs') {
    return `<div class="jr-grid">${side(`<button class="btn pri jr-block" data-act="j-npc-new">${icon('plus')} Nouveau PNJ</button>${search('Rechercher un PNJ…')}
      ${rappel('jnpc', `Chaque PNJ a sa fiche : rôle, nature (humain, ange, démon…), attitude, où le trouver, notes, image, et les sessions où vous l’avez croisé.`, 'Aide')}`)}
      <section class="card"><h2>Personnages non joueurs</h2>${npcCards(j)}<p class="empty jr-none" hidden>Rien ne correspond.</p></section></div>`;
  }
  if (view === 'lieux') {
    return `<div class="jr-grid">${side(`<button class="btn pri jr-block" data-act="j-place-new">${icon('plus')} Nouveau lieu</button>${search('Rechercher un lieu…')}
      ${rappel('jlieu', `Chaque lieu a sa fiche : type, où il se trouve, notes, image (plan, photo), les PNJ qu’on y trouve et les sessions où vous y êtes passés.`, 'Aide')}`)}
      <section class="card"><h2>Lieux importants</h2>${placeCards(j)}<p class="empty jr-none" hidden>Rien ne correspond.</p></section></div>`;
  }
  if (!list.length) {
    return `<div class="jr-grid">${side(`<button class="btn pri jr-block" data-act="j-new">${icon('plus')} Première session</button>`)}
      <section class="card"><h2>Une page par séance</h2><p style="margin:0">Ce qui s’est passé, les PNJ rencontrés, les lieux visités, les PA et récompenses, et les pistes à suivre (celles en cours restent affichées en haut). Les PNJ et les lieux ont chacun leur fiche, reliée aux sessions.</p></section></div>`;
  }
  const cur = list.find((s) => s.id === ui.jSession) || list[0];
  ui.jSession = cur.id;
  const sid = cur.id;
  const open = list.flatMap((s) => (s.todos || []).map((t) => ({ s, t }))).filter((y) => !y.t.done);
  const items = list.map((s) => `<button class="jr-item ${s === cur ? 'on' : ''}" data-act="j-open" data-id="${s.id}" data-search="${esc(norm(sessionText(s, j) + ' ' + secretText('s', s.id)))}">
      <b>S${s.n}</b><span>${esc(s.title || 'Sans titre')}</span><small>${jDay(s.date)}</small></button>`).join('');
  return `<div class="jr-grid">${side(`<button class="btn pri jr-block" data-act="j-new">${icon('plus')} Nouvelle session</button>${search('Rechercher dans le journal…')}
      <div class="jr-items">${items}</div><p class="empty jr-none" hidden>Rien ne correspond.</p>`)}
    <div class="jr-main">
      ${open.length ? `<section class="card jr-open"><h2>Pistes en cours</h2>
        ${open.map(({ s, t }) => `<label class="jr-todo"><input type="checkbox" data-act="j-todo" data-sid="${s.id}" data-tid="${t.id}"><span>${esc(t.t)}</span><small class="muted">S${s.n}</small></label>`).join('')}
      </section>` : ''}
      <section class="card jr-page">
        <div class="jr-head">
          <span class="jr-num">Session ${cur.n}</span>
          <div class="field jr-title">${jField(sid, 'title', cur.title, 'placeholder="Titre de la séance"')}</div>
          <div class="field jr-date">${jField(sid, 'date', cur.date, 'type="date"')}</div>
          <button class="ibtn" data-act="j-del" title="Supprimer cette session">${icon('trash')}</button>
        </div>
        ${jEd(cur, 'title')}
        <div class="field" style="margin-top:8px"><label>Résumé ${jEd(cur, 'summary')}</label>${jField(sid, 'summary', cur.summary, 'rows="6" placeholder="Ce qui s’est passé…"', true)}</div>
        <div class="grid g2" style="margin-top:8px">
          <div class="field"><label>PNJ rencontrés</label>
            <div class="jr-chips">${(cur.npcIds || []).map((id) => npcOf(j, id)).filter(Boolean).map((n) => `<span class="jr-link att-${n.attitude || 'inconnu'}"><button data-act="j-npc-open" data-id="${n.id}">${npcFace(n, 'mini')}${npcName(n)}</button><button class="x" data-act="j-npc-unlink" data-id="${n.id}" title="Retirer de la session">×</button></span>`).join('')}</div>
            <form class="jr-add" data-jform="npc"><input class="inp" name="n" list="jr-npcs" autocomplete="off" placeholder="Nom du PNJ (déjà croisé ou nouveau)"><button class="btn sm" type="submit">${icon('plus')}</button></form>
            <datalist id="jr-npcs">${j.npcs.filter((n) => !(cur.npcIds || []).includes(n.id)).map((n) => `<option value="${esc(n.name)}">`).join('')}</datalist>
            ${cur.npcs ? `<label class="small muted">Notes</label>${jField(sid, 'npcs', cur.npcs, 'rows="2"', true)}` : ''}
          </div>
          <div class="field"><label>Lieux visités</label>
            <div class="jr-chips">${(cur.placeIds || []).map((id) => placeOf(j, id)).filter(Boolean).map((l) => `<span class="jr-link"><button data-act="j-place-open" data-id="${l.id}">${placeKind(l)[1]} ${esc(l.name)}</button><button class="x" data-act="j-place-unlink" data-id="${l.id}" title="Retirer de la session">×</button></span>`).join('')}</div>
            <form class="jr-add" data-jform="place"><input class="inp" name="n" list="jr-places" autocomplete="off" placeholder="Nom du lieu (déjà connu ou nouveau)"><button class="btn sm" type="submit">${icon('plus')}</button></form>
            <datalist id="jr-places">${j.lieux.filter((l) => !(cur.placeIds || []).includes(l.id)).map((l) => `<option value="${esc(l.name)}">`).join('')}</datalist>
            ${cur.places ? `<label class="small muted">Notes</label>${jField(sid, 'places', cur.places, 'rows="2"', true)}` : ''}
          </div>
        </div>
        <div class="field" style="margin-top:8px"><label>PA, récompenses et objets ${jEd(cur, 'loot')}</label>${jField(sid, 'loot', cur.loot, 'rows="3" placeholder="PA gagnés, faveurs du supérieur, objets trouvés, dettes…"', true)}</div>
        ${sessionScenes(sid)}
        ${sessionDocs(sid)}
        <div style="margin-top:8px">${secretFields('s', sid)}</div>
        <h3>Pistes et choses à faire</h3>
        ${(cur.todos || []).map((t) => `<div class="jr-todo-row ${t.done ? 'done' : ''}">
            <input type="checkbox" data-act="j-todo" data-sid="${sid}" data-tid="${t.id}" ${t.done ? 'checked' : ''}>
            <input class="inp" data-jt="${sid}|${t.id}" value="${esc(t.t)}">
            <button class="ibtn" data-act="j-todo-del" data-tid="${t.id}" title="Supprimer">${icon('trash')}</button>
          </div>`).join('')}
        <form class="jr-add" data-jform="todo"><input class="inp" name="t" placeholder="Ajouter une piste (ex. Retrouver le dealer de la rue Myrha)"><button class="btn sm" type="submit">${icon('plus')}</button></form>
      </section>
    </div></div>`;
}
// Recherche : on masque ce qui ne correspond pas, sans tout redessiner
function filterJournal() {
  const q = norm(ui.jSearch || '').trim();
  let shown = 0; const els = $app.querySelectorAll('.jr-grid [data-search]');
  els.forEach((el) => { const ok = !q || el.dataset.search.includes(q); el.hidden = !ok; if (ok) shown++; });
  $app.querySelectorAll('.jr-none').forEach((el) => { el.hidden = !(els.length && !shown); });
}
async function journalAction(act, b) {
  const j = J(); if (!j && !['j-view'].includes(act)) return;
  const id = b.dataset.id;
  switch (act) {
    case 'j-view': ui.jView = b.dataset.v; ui.jSearch = ''; render(); return window.scrollTo(0, 0);
    case 'j-new': {
      const sid = jUid();
      if (jApply({ t: 'j:new', session: { id: sid, date: todayISO() } }, false)) { ui.jSession = sid; ui.jSearch = ''; ui.jView = 'sessions'; render(); window.scrollTo(0, 0); }
      return;
    }
    case 'j-open': ui.jSession = id; render(); if (innerWidth < 900) document.querySelector('.jr-page')?.scrollIntoView({ block: 'start' }); return;
    case 'j-go': ui.jView = 'sessions'; ui.jSession = id; ui.jSearch = ''; if (dlg.open) closeDlg(); render(); document.querySelector('.jr-page')?.scrollIntoView({ block: 'start' }); return;
    case 'j-del': {
      const s = j.journal.find((x) => x.id === ui.jSession); if (!s) return;
      if (!(await confirmDlg('Supprimer la session', `Supprimer la session ${s.n}${s.title ? ` « ${esc(s.title)} »` : ''} et ses notes ?${jCtx().shared ? ' Elle disparaîtra pour toute la table.' : ''}`))) return;
      ui.jSession = null; jApply({ t: 'j:del', sid: s.id }); return;
    }
    case 'j-todo': return jApply({ t: 'j:todoSet', sid: b.dataset.sid, tid: b.dataset.tid, v: { done: b.checked } });
    case 'j-todo-del': return jApply({ t: 'j:todoDel', sid: ui.jSession, tid: b.dataset.tid });
    case 'j-npc-new': return npcDialog(null);
    case 'j-npc-open': { const n = npcOf(j, id); if (n) npcDialog(n); return; }
    case 'j-npc-unlink': return jApply({ t: 'j:npcUnlink', sid: ui.jSession, nid: id });
    case 'j-place-new': return placeDialog(null);
    case 'j-place-open': { const l = placeOf(j, id); if (l) placeDialog(l); return; }
    case 'j-place-unlink': return jApply({ t: 'j:placeUnlink', sid: ui.jSession, pid: id });
    case 'j-hist-f': ui.jHistF = b.dataset.v; return render();
    case 'j-scene': { // ouvrir la scène dans son scénario
      const s = scen.get(b.dataset.scen); if (!s) return;
      ui.mjSec = 'scen'; ui.scenId = s.id; ui.npcEdit = null; ui.open['scx' + b.dataset.scene] = true;
      localStorage.setItem('insmv.mjsec', 'scen'); localStorage.setItem('insmv.scen', s.id);
      render(); return scrollToScene(b.dataset.scene);
    }
    case 'j-mjdoc': { const s = scen.get(b.dataset.scen); const sc = s && curScene(s, b.dataset.scene); const d = sc?.docs?.find((x) => x.id === id); if (d) docViewMJ(s, sc, d); return; }
    case 'j-doc': { const d = dw.list.find((x) => x.id === id); if (d) docViewPlayer(d); return; }
    case 'j-import-hide': { const c = C(); (c.jImportHide ||= []).push(c.table); toast('Proposition masquée'); return commit(); }
    case 'j-import': {
      const c = C(); const p = c?.jrnl; if (!p) return;
      if (!(await confirmDlg('Verser mon journal', `Copier tes ${p.journal.length} session(s), ${p.npcs.length} PNJ et ${p.lieux.length} lieu(x) dans le journal de la table ? Les autres joueurs et le MJ les verront. Ton journal personnel reste dans ta fiche.`))) return;
      jApply({ t: 'j:import', journal: p.journal, npcs: p.npcs, lieux: p.lieux }); toast('Journal versé dans la table'); return;
    }
  }
}
// Ajout rapide depuis une session : PNJ, lieu (déjà connu ou nouveau) ou piste
function journalSubmit(form) {
  const j = J(); const sid = ui.jSession; if (!j || !sid) return;
  const kind = form.dataset.jform; const inp = form.querySelector('input'); const v = inp.value.trim();
  if (!v) return;
  if (kind === 'npc') {
    const known = j.npcs.find((n) => norm(n.name) === norm(v));
    if (known) jApply({ t: 'j:npcLink', sid, nid: known.id });
    else jApply({ t: 'j:npcAdd', npc: { id: jUid(), name: v, role: '', nature: 'inconnu', place: '', attitude: 'inconnu', notes: '' }, sid });
  } else if (kind === 'place') {
    const known = j.lieux.find((l) => norm(l.name) === norm(v));
    if (known) { const s = j.journal.find((x) => x.id === sid); if (!(s.placeIds || []).includes(known.id)) jApply({ t: 'j:placeAdd', place: known, sid }); }
    else jApply({ t: 'j:placeAdd', place: { id: jUid(), name: v, kind: 'autre', where: '', notes: '', npcIds: [] }, sid });
  } else if (kind === 'todo') jApply({ t: 'j:todoAdd', sid, todo: { id: jUid(), t: v, done: false } });
  setTimeout(() => document.querySelector(`form[data-jform="${kind}"] input`)?.focus());
}
// Champ du journal modifié (à la sortie du champ) : pas de redessin, l'écran montre déjà la valeur
function journalChange(el) {
  if (el.dataset.jf) {
    const [sid, field] = el.dataset.jf.split('|');
    jApply({ t: 'j:set', sid, field, value: field === 'date' ? el.value : el.value.replace(/\s+$/, '') }, false);
    if (field === 'title') { const it = $app.querySelector('.jr-item.on span'); if (it) it.textContent = el.value || 'Sans titre'; }
    if (field === 'date') { const it = $app.querySelector('.jr-item.on small'); if (it) it.textContent = jDay(el.value); }
  } else if (el.dataset.js) {
    const [k, id] = el.dataset.js.split('|'); setMySecret(k, id, el.value.trim());
  } else if (el.dataset.jm) {
    const [k, id] = el.dataset.jm.split('|'); table.setJNote(k, id, el.value.trim());
  } else if (el.dataset.jt) {
    const [sid, tid] = el.dataset.jt.split('|');
    const v = el.value.trim(); if (!v) return render();
    jApply({ t: 'j:todoSet', sid, tid, v: { t: v } }, false);
  }
  renderIfLater();
}
// Vue MJ : journal des choix (sur l'appareil du MJ) ou journal de campagne (partagé avec la table)
function renderMJJournal() {
  const v = ui.mjJr === 'campagne' ? 'campagne' : 'choix';
  return `<div class="seg mj-jr-seg">${[['choix', 'Journal des choix'], ['campagne', 'Journal de campagne']].map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-act="mj-jr" data-v="${k}">${l}</button>`).join('')}</div>
    ${v === 'campagne' ? renderJournal() : renderMemo()}`;
}

// ================= Documents de scène (lettre reçue, photo, plan…) =================
// MJ : sc.docs = [{ id, title, text, shared: { [table]: { to: [id perso], at } } }], image dans IndexedDB (docImg).
// « Montrer aux joueurs » envoie l'image dans groups/{table}/docs/{id}, lisible seulement par le MJ et les
// comptes destinataires (règle Firestore). Le joueur la reçoit en direct et la retrouve dans Journal › Documents.
const DOC_MAX = [1600, 1600, 650000]; // une lettre doit rester lisible ; un document Firestore fait 1 Mo au plus
const docSharedTo = (d) => { const t = jTid(); return (t && d.shared?.[t]?.to) || []; };
const charName = (id) => { const x = table.characters().find((y) => y.id === id); return x ? (x.c.nom || x.player || '?') : null; };
function hydrateDocImgs() {
  $app.querySelectorAll('img[data-docimg]:not([src])').forEach(async (im) => { const v = await docImg.get(im.dataset.docimg); if (v) im.src = v; else im.alt = 'Image absente de cet appareil'; });
}
function sceneDocs(s, sc) {
  const docs = sc.docs || []; const at = `data-scene="${esc(sc.id)}"`;
  return `<div class="sc-docs">${docs.map((d) => {
    const to = docSharedTo(d).map(charName).filter(Boolean);
    return `<button class="doc-thumb" data-act="sc-doc-open" ${at} data-key="${esc(d.id)}"><img data-docimg="${esc(d.id)}" alt=""><span>${esc(d.title || 'Document')}</span>${to.length ? `<small>👁 ${esc(to.join(', '))}</small>` : ''}</button>`;
  }).join('')}<button class="doc-thumb add" data-act="sc-doc-add" ${at}>${icon('image')}<span>Document</span><small>lettre, photo…</small></button></div>`;
}
// Ajout ou modification d'un document (img : nouvelle image choisie)
function docEditDialog(s, sc, d, img) {
  const isNew = !d;
  dialog(isNew ? 'Nouveau document' : 'Modifier le document', `<img class="doc-full" id="dd-img" src="${img || docImg.peek(d.id) || ''}" alt="">
    <div class="grid" style="margin-top:8px">${F.text('title', 'Titre', d?.title || '', '', 'placeholder="Ex. Lettre de l’évêque"')}
      <div class="field"><label>Transcription (facultatif)</label><textarea name="text" placeholder="Le texte de la lettre, pour les écritures difficiles à lire…">${esc(d?.text || '')}</textarea></div></div>
    <div class="row" style="margin-top:6px">${canCamera() ? '<button class="btn sm" id="dd-cam">Photo</button>' : ''}<button class="btn sm" id="dd-file">Changer l’image</button></div>`,
  `${isNew ? '' : `<button class="btn danger" id="dd-del">${icon('trash')}</button><span class="spacer"></span>`}<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="dd-ok">Enregistrer</button>`);
  let fresh = img || null;
  if (d && !fresh) docImg.get(d.id).then((v) => { const im = dlg.querySelector('#dd-img'); if (im && v && !fresh) im.src = v; });
  const pick = (camera) => chooseImage(camera, async (file) => {
    try { fresh = await readPortrait(file, ...DOC_MAX); dlg.querySelector('#dd-img').src = fresh; } catch (e) { toast(e.message || 'Image illisible'); }
  });
  dlg.querySelector('#dd-file').onclick = () => pick(false);
  const cam = dlg.querySelector('#dd-cam'); if (cam) cam.onclick = () => pick(true);
  if (isNew) dlg.querySelector('[name=title]').focus();
  dlg.querySelector('#dd-ok').onclick = async () => {
    const title = dlg.querySelector('[name=title]').value.trim() || 'Document';
    const text = dlg.querySelector('[name=text]').value.trim();
    const doc = d || { id: jUid(), shared: {} };
    try { if (fresh) await docImg.put(doc.id, fresh); } catch { return toast('Image non enregistrée (stockage du navigateur plein ?)'); }
    Object.assign(doc, { title, text });
    if (isNew) (sc.docs ||= []).push(doc);
    scen.save(s); closeDlg(); render();
    // Déjà montré : les joueurs voient la version corrigée (sans nouvelle alerte)
    for (const [tid, sh] of Object.entries(doc.shared || {})) {
      if (!sh?.toUids?.length) continue;
      const im = await docImg.get(doc.id);
      cloud.shareDoc(tid, doc.id, { to: sh.toUids, title, text, img: im, at: sh.at, sid: sh.sid, sn: sh.sn }).catch(() => {});
    }
  };
  const del = dlg.querySelector('#dd-del');
  if (del) del.onclick = async () => {
    closeDlg();
    if (!(await confirmDlg('Supprimer le document', `Supprimer « ${esc(d.title)} » ?${Object.keys(d.shared || {}).length ? ' Les joueurs qui l’ont reçu ne le verront plus.' : ''}`))) return;
    for (const tid of Object.keys(d.shared || {})) cloud.unshareDoc(tid, d.id).catch(() => {});
    sc.docs = (sc.docs || []).filter((x) => x !== d); docImg.remove(d.id); scen.save(s); render();
  };
}
// Image d'un document : toucher pour zoomer ; « Plein écran » (vrai plein écran si le navigateur le permet,
// sinon l'image couvre l'écran, par exemple sur iPhone) ; ✕ ou Échap pour revenir
function docZoomWire() {
  const box = dlg.querySelector('#dz'); if (!box) return;
  const isFs = () => document.fullscreenElement === box || document.webkitFullscreenElement === box || box.classList.contains('fs');
  const exit = () => {
    if (document.fullscreenElement === box) document.exitFullscreen?.();
    else if (document.webkitFullscreenElement === box) document.webkitExitFullscreen?.();
    box.classList.remove('fs', 'on');
  };
  const enter = () => {
    box.classList.remove('on');
    const req = box.requestFullscreen || box.webkitRequestFullscreen;
    if (req) Promise.resolve(req.call(box)).then(() => box.classList.add('fs')).catch(() => box.classList.add('fs'));
    else box.classList.add('fs');
  };
  box.onclick = (e) => { if (e.target.closest('.doc-fs-x')) { e.stopPropagation(); return exit(); } box.classList.toggle('on'); };
  box.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); box.classList.toggle('on'); } };
  const btn = dlg.querySelector('#dz-fs'); if (btn) btn.onclick = enter;
  const sync = () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) box.classList.remove('fs'); };
  document.addEventListener('fullscreenchange', sync); document.addEventListener('webkitfullscreenchange', sync);
  // Échap sur le faux plein écran : on revient à la fenêtre au lieu de la fermer
  dlg.addEventListener('cancel', (e) => { if (box.isConnected && box.classList.contains('fs') && !document.fullscreenElement) { e.preventDefault(); exit(); } }, { once: true });
  onRealClose(() => { if (isFs()) exit(); document.removeEventListener('fullscreenchange', sync); document.removeEventListener('webkitfullscreenchange', sync); });
}
function docViewMJ(s, sc, d) {
  const to = docSharedTo(d).map(charName).filter(Boolean);
  dialog(esc(d.title || 'Document'), `<div class="doc-zoom" id="dz" role="button" tabindex="0"><img class="doc-full" src="${docImg.peek(d.id) || ''}" alt=""><button class="doc-fs-x" title="Quitter le plein écran">✕</button></div>
    ${d.text ? `<p class="doc-text">${esc(d.text)}</p>` : ''}
    <p class="small muted">${jTid() ? (to.length ? `👁 Montré à ${esc(to.join(', '))}` : 'Pas encore montré aux joueurs de cette table.') : 'Ouvre une table (onglet Joueurs) pour le montrer aux joueurs.'}</p>`,
  `<button class="btn" id="dv-edit">${icon('edit')} Modifier</button><button class="btn" id="dz-fs">⛶ Plein écran</button><span class="spacer"></span>${jTid() ? `<button class="btn pri" id="dv-share">👁 Montrer aux joueurs</button>` : ''}`);
  docImg.get(d.id).then((v) => { const im = dlg.querySelector('#dz img'); if (im && v) im.src = v; });
  docZoomWire();
  dlg.querySelector('#dv-edit').onclick = () => docEditDialog(s, sc, d);
  const sh = dlg.querySelector('#dv-share'); if (sh) sh.onclick = () => docShareDialog(s, sc, d);
}
// Choix des destinataires : un, plusieurs ou tous les personnages de la table ouverte
function docShareDialog(s, sc, d) {
  const tid = jTid(); const chars = table.characters();
  if (!chars.length) return toast('Aucun personnage à cette table');
  const cur = new Set(docSharedTo(d));
  dialog(`Montrer « ${esc(d.title)} »`, `<label class="chk"><input type="checkbox" id="ds-all" ${chars.every((x) => cur.has(x.id)) ? 'checked' : ''}> <b>Tous les joueurs</b></label>
    <div class="annexes" style="margin-top:6px">${chars.map((x) => `<label class="chk pjchk"><input type="checkbox" name="to" value="${esc(x.id)}" ${cur.has(x.id) ? 'checked' : ''}> ${esc(x.c.nom || 'Sans nom')} <small class="muted">(${esc(x.player || '')})</small></label>`).join('')}</div>
    <p class="small muted">Seuls les destinataires peuvent l’ouvrir : le document s’affiche aussitôt chez eux et reste dans leur Journal › Documents. Décoche tout pour le retirer.</p>
    <p class="small muted">${lastSession() ? `Rattaché à la <b>session ${lastSession().n}</b>${lastSession().title ? ` (${esc(lastSession().title)})` : ''} du journal de la table.` : 'Le journal de la table n’a pas encore de session : le document ne sera rattaché à aucune.'}</p>`,
  `<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="ds-ok">Montrer</button>`);
  const boxes = [...dlg.querySelectorAll('[name=to]')]; const all = dlg.querySelector('#ds-all');
  all.onchange = () => boxes.forEach((b) => { b.checked = all.checked; });
  boxes.forEach((b) => { b.onchange = () => { all.checked = boxes.every((x) => x.checked); }; });
  dlg.querySelector('#ds-ok').onclick = async () => {
    const ids = boxes.filter((b) => b.checked).map((b) => b.value);
    const uids = [...new Set(chars.filter((x) => ids.includes(x.id)).map((x) => x.owner).filter(Boolean))];
    const btn = dlg.querySelector('#ds-ok'); btn.disabled = true;
    try {
      await store.ensureUser();
      if (!uids.length) {
        if (d.shared?.[tid]) await cloud.unshareDoc(tid, d.id);
        delete d.shared?.[tid]; toast('Document retiré');
      } else {
        const img = await docImg.get(d.id); if (!img) throw new Error('Image absente de cet appareil');
        const at = Date.now(); const ses = lastSession();
        const link = { sid: ses?.id || '', sn: ses?.n || 0 };
        await cloud.shareDoc(tid, d.id, { to: uids, title: d.title, text: d.text, img, at, ...link });
        (d.shared ||= {})[tid] = { to: ids, toUids: uids, at, ...link };
        toast(`Montré à ${ids.map(charName).join(', ')}`);
      }
      scen.save(s); closeDlg(); render();
    } catch (e) {
      btn.disabled = false;
      toast(e?.code === 'permission-denied' ? 'Refusé par Firebase : ajoute la règle des documents (voir README)' : errText(e));
    }
  };
}

// ---- Côté joueur : documents reçus de la table du personnage ----
const dw = { key: '', list: [], stop: null, err: '' };
const SEEN_KEY = 'insmv.docSeen';
const docSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY)) || []); } catch { return new Set(); } };
function docWatch() {
  const c = ui.screen === 'perso' ? C() : null;
  const tid = c?.table && store.configured ? c.table : null;
  if (dw.key === (tid || '')) return;
  dw.stop?.(); Object.assign(dw, { key: tid || '', list: [], stop: null, err: '' });
  if (!tid) return;
  store.connectedUser().then((u) => {
    if (dw.key !== tid) return;
    if (!u) { dw.err = 'Non connecté'; return; }
    dw.stop = cloud.watchMyDocs(tid, (list) => { if (dw.key !== tid) return; dw.list = list; dw.err = ''; docArrived(); jRefresh(); },
      (e) => { dw.err = e?.code === 'permission-denied' ? 'Documents refusés par Firebase (règle manquante)' : errText(e); });
  }).catch(() => {});
}
// Nouveau document (ou montré de nouveau) : il s'ouvre aussitôt, comme une feuille tendue à la table
function docArrived() {
  const seen = docSeen(); const fresh = dw.list.filter((d) => !seen.has(`${d.id}:${d.at}`));
  if (!fresh.length) return;
  fresh.forEach((d) => seen.add(`${d.id}:${d.at}`));
  localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-300)));
  const d = fresh[0];
  if (dlg.open) return toast(`📜 Document reçu : ${d.title} (Journal › Documents)`);
  docViewPlayer(d);
}
function docViewPlayer(d) {
  dialog(`📜 ${esc(d.title || 'Document')}`, `<div class="doc-zoom" id="dz" role="button" tabindex="0"><img class="doc-full" src="${d.img}" alt=""><button class="doc-fs-x" title="Quitter le plein écran">✕</button></div>
    ${d.text ? `<p class="doc-text">${esc(d.text)}</p>` : ''}<p class="small muted">Montré par le MJ ${ago(d.at)}. Touche l’image pour l’agrandir.</p>`,
    '<button class="btn pri" id="dz-fs">⛶ Plein écran</button>');
  docZoomWire();
}
// Documents rattachés à une session du journal : montrés (MJ, depuis ses scénarios) ou reçus (joueur)
function sessionDocs(sid) {
  if (ui.screen === 'mj') {
    const t = jTid(); if (!t) return '';
    const out = [];
    for (const s of scen.all()) for (const sc of s.scenes || []) for (const d of sc.docs || []) if (d.shared?.[t]?.sid === sid) out.push({ s, sc, d });
    if (!out.length) return '';
    return `<div class="field" style="margin-top:8px"><label>📜 Documents montrés</label><div class="jr-chips">${out.map(({ s, sc, d }) => `<button class="jr-chip" data-act="j-mjdoc" data-scen="${esc(s.id)}" data-scene="${esc(sc.id)}" data-id="${esc(d.id)}" title="${esc(`${s.nom} › ${sc.nom}`)}">📜 ${esc(d.title || 'Document')} <small class="muted">→ ${esc(docSharedTo(d).map(charName).filter(Boolean).join(', '))}</small></button>`).join('')}</div></div>`;
  }
  const mine = dw.list.filter((d) => d.sid === sid);
  if (!mine.length) return '';
  return `<div class="field" style="margin-top:8px"><label>📜 Documents reçus</label><div class="jr-chips">${mine.map((d) => `<button class="jr-chip" data-act="j-doc" data-id="${esc(d.id)}">📜 ${esc(d.title || 'Document')}</button>`).join('')}</div></div>`;
}
function renderDocsReceived() {
  if (dw.err) return `<div class="empty">${esc(dw.err)}</div>`;
  if (!dw.list.length) return '<div class="empty">Aucun document pour l’instant. Quand le MJ te montre une lettre, une photo ou un plan, il s’ouvre ici.</div>';
  return `<div class="docs-grid">${dw.list.map((d) => `<button class="doc-thumb" data-act="j-doc" data-id="${esc(d.id)}" data-search="${esc(norm(d.title + ' ' + d.text))}"><img src="${d.img}" alt=""><span>${esc(d.title || 'Document')}</span><small>${d.sn ? `S${d.sn} · ` : ''}${ago(d.at)}</small></button>`).join('')}</div>`;
}

// ================= Notifications (notif.js) =================
// Ce qui attend le MJ ou le joueur. Un bandeau ne montre jamais le texte d'un message : un voisin peut voir l'écran.
const lesServ = (sup) => 'les ' + MSG.service(sup).replace(/^S/, 's');
function notifMJ() {
  const t = table.current; const st = t?.state; const reg = table.reg; if (!st?.adm?.on || !reg) return null;
  const vu = document.getElementById('chat-log') && mjChatX(); const out = [];
  for (const x of admChars()) {
    const nom = x.c.nom || 'Sans nom'; const ouvert = (who) => !!vu && vu.id === x.id && mjChatW(vu) === who;
    for (const m of MSG.unread(st, x.id, 'contact', 'pj', reg.vu?.[x.id])) out.push({ id: 'm:' + m.id, k: 'msg', nom, titre: `${nom} écrit à son contact`, ouvert: ouvert('contact'), go: { mj: t.id, id: x.id, who: 'contact' } });
    for (const d of MSG.dossiers(st, x.id)) {
      if (d.close) continue;
      const l = MSG.thread(st, x.id, d.id); const go = { mj: t.id, id: x.id, who: d.id };
      l.forEach((m, i) => {
        const e = MSG.etat(m, st, reg); const r = reg.msg?.[m.id];
        if (e === 'atraiter') out.push({ id: 'm:' + m.id, k: 'msg', nom, ouvert: ouvert(d.id), go, ...(m.rel ? { titre: `${nom} relance ${lesServ(d.sup)}` } : i ? { titre: `${nom} répond à un service`, sub: MSG.service(d.sup) } : { titre: `${nom} ouvre un dossier`, sub: [MSG.service(d.sup), d.trait !== 'ordinaire' && MSG.TRAIT[d.trait].n.toLowerCase()].filter(Boolean).join(', ') }) });
        else if (e === 'arrive' && r.le && r.due > r.le) out.push({ id: 'a:' + m.id, k: 'arr', nom, titre: 'Un dossier est arrivé : à toi de répondre', sub: `${nom}, ${MSG.service(d.sup)}`, ouvert: ouvert(d.id), go });
      });
    }
  }
  for (const r of admReqs()) {
    const x = mjCharById(r.char); if (!x || reg.dec?.[r.id]) continue; const nom = x.c.nom || 'Sans nom';
    out.push({ id: 'r:' + r.id, k: 'req', nom, titre: `${nom} ${{ exiger: 'exige une récompense', autre: 'dépose une requête' }[r.type] || 'demande une récompense'}`, go: { mj: t.id, req: true } });
  }
  return out;
}
function direMJ(l) {
  if (l.length === 1) return l[0];
  const tous = (k) => l.every((x) => x.k === k); const go = l.every((x) => x.go.who && x.go.who === l[0].go.who && x.go.id === l[0].go.id) ? l[0].go : { mj: l[0].go.mj, req: tous('req') };
  return { titre: tous('arr') ? `${l.length} dossiers sont arrivés : à toi de répondre` : tous('msg') ? `${l.length} nouveaux messages` : tous('req') ? `${l.length} nouvelles demandes` : `${l.length} nouveautés à l’administration`, sub: [...new Set(l.map((x) => x.nom))].join(', '), go };
}
function notifPJ(c) {
  if (!admOn(c) || !admSt(c)) return null;
  const vu = document.getElementById('chat-log') ? chatCur(c) : null; const out = (c.adm.nv || []).map((id) => ({ id: 'd:' + id, k: 'adm', titre: 'L’administration vous a répondu', go: { pj: c.id, adm: true } }));
  const add = (who, fn) => MSG.unread(jw.state, c.id, who, 'mj', c.adm.chatVu).forEach((m) => out.push({ id: 'm:' + m.id, k: 'msg', ouvert: vu === who, go: { pj: c.id, who }, ...fn(m) }));
  add('contact', () => ({ titre: 'Votre contact vous écrit' }));
  for (const d of chatDos(c)) add(d.id, (m) => (m.sign ? { titre: `${d.sup} vous écrit en personne`, fort: true } : { titre: `${MSG.service(d.sup)} : ${MSG.thread(jw.state, c.id, d.id).some((y) => y.from === 'pj') ? 'réponse reçue' : 'nouveau courrier'}` }));
  return out;
}
function direPJ(l) {
  if (l.length === 1) return l[0];
  const f = l.find((x) => x.fort); if (f) return { ...f, sub: `et ${l.length - 1} autre${l.length > 2 ? 's' : ''} message${l.length > 2 ? 's' : ''}` };
  const meme = l.every((x) => x.go.who === l[0].go.who && x.go.adm === l[0].go.adm);
  return { titre: meme ? l[0].titre : `${l.length} nouveaux messages`, sub: meme ? `${l.length} messages` : '', go: meme ? l[0].go : { pj: l[0].go.pj } };
}
function notifPoll() {
  const mj = ui.screen === 'mj'; const c = mj ? null : C(); const l = mj ? notifMJ() : c && notifPJ(c);
  if (c && l && ui.tab === 'carnet' && ui.site === 'adm' && c.adm.nv?.length && !document.hidden && !dlg.open) { c.adm.nv = []; commit(false); return notifPoll(); } // page « Mes demandes » affichée : courrier lu
  const b = document.querySelector(mj ? 'nav.tabs [data-v="joueurs"]' : 'nav.tabs [data-tab="carnet"]'); const n = !l ? 0 : mj ? admCount() : l.length;
  b?.querySelector('.nav-n')?.remove();
  if (b && n) b.insertAdjacentHTML('beforeend', `<b class="nav-n">${n > 99 ? '99+' : n}<span class="sr"> en attente</span></b>`);
  if (l) notif.poll(mj ? `mj:${table.current.id}` : `pj:${c.id}`, l, mj ? direMJ : direPJ, !dlg.open); else if (!mj && !c?.table) notif.hide();
}
function notifGo(go) {
  if (dlg.open) closeDlg();
  if (go.mj) {
    if (ui.screen !== 'mj' || table.openId !== go.mj) return; // la table a changé entre-temps
    ui.mjSec = 'joueurs'; localStorage.setItem('insmv.mjsec', 'joueurs'); ui.mjTab = 'adm';
    if (!go.req) { if (go.id) ui.mjChat = go.id; if (ui.mjChatWho !== (go.who || null)) { ui.chatForm = {}; ui.chatDraft = ''; } ui.mjChatWho = go.who || null; }
    render(); document.getElementById(go.req ? 'req-card' : 'chat-card')?.scrollIntoView({ block: 'start' }); return;
  }
  const c = C(); if (ui.screen !== 'perso' || c?.id !== go.pj) return;
  ui.tab = 'carnet'; localStorage.setItem('insmv.tab', 'carnet');
  if (go.adm) {
    const nv = c.adm.nv || []; const l = (c.adm.log || []).filter((m) => nv.includes(m.id)); c.adm.nv = []; commit(false);
    ui.site = 'adm'; render(); window.scrollTo(0, 0); if (l.length) admMsgDialog(l); return;
  }
  if (ui.chatWho !== (go.who || null)) { ui.chatForm = {}; ui.chatDraft = ''; }
  ui.site = 'messages'; ui.chatWho = go.who || null; render(); window.scrollTo(0, 0);
}
function notifDialog() {
  const row = (k, titre, sous, ok = true) => `<button class="choice" data-dact="notif-${k}" ${ok ? '' : 'disabled'}><span><b>${titre} : ${ok ? (notif.get(k) ? 'activé' : 'coupé') : 'indisponible ici'}</b><small>${sous}</small></span></button>`;
  dialog('Notifications', `<p class="small muted" style="margin-top:0">Un bandeau et un chiffre rouge signalent les nouveautés de l'administration. Ces réglages ne valent que pour cet appareil.</p>
    ${row('vib', 'Vibreur', 'Téléphones Android seulement', notif.canVib())}
    ${row('son', 'Son', 'Deux notes à chaque nouveauté')}
    ${row('sys', 'Affichage par le système', notif.canSys() ? 'Quand l’appli est ouverte en arrière-plan. Jamais le texte du message.' : 'Sur iPhone et iPad, installe d’abord l’appli sur l’écran d’accueil', notif.canSys())}
    <p class="small muted">Appli fermée ou téléphone en veille depuis un moment : rien n'arrive. Le bandeau t'attend au retour.</p>`);
}
notif.init(notifGo);
document.addEventListener('visibilitychange', () => { if (!document.hidden) notifPoll(); });

// ================= Administration : PA secrets et demandes à la hiérarchie (adm.js) =================
const admOn = (c) => !!c?.adm?.on;
const admSt = (c) => (jw.id === c.table ? jw.state?.adm : null) || null; // administration de la table, vue du joueur
const jj = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
// Réponses du MJ : appliquées à la fiche dès qu'elles arrivent. On attend que la fiche soit à jour (synchronisée depuis peu),
// sinon un appareil resté en retard écraserait ce qui a été fait sur un autre.
function admReceive() {
  const id = jw.id; const st = jw.state; if (!id || !st) return;
  const on = (c) => !!st.adm?.on && ADM.admType(c);
  const todo = store.list().filter((c) => c.table === id && c.creation !== 'crea' && (on(c) !== admOn(c) || (on(c) && ADM.unread(c, st).length)));
  if (!todo.length) return;
  if (!['synced', 'pending'].includes(store.status.state) || Date.now() - store.meta.lastSync > 120000) { store.sync(); return; } // la suite au retour de la synchro
  for (const c of todo) {
    c.adm ||= { seen: [], log: [] }; c.adm.on = on(c);
    const got = on(c) ? ADM.receive(c, st) : [];
    if (got.length) c.adm.nv = [...(c.adm.nv || []), ...got.map((m) => m.id)].slice(-20); // pas encore lus : bandeau et pastille
    c.updatedAt = Date.now(); store.save();
    table.schedule(c, () => store.save());
  }
  if (ui.screen !== 'perso') return;
  if (typingIn($app)) { renderLater = true; notifPoll(); } else render();
}
const admMsg = (m) => `<div class="adm-msg ${m.ok === false || m.kind === 'sanction' || /Catastrophe|Échec/.test(m.verdict || '') ? 'no' : ''}"><div><b>${esc(m.titre)}</b>${m.verdict ? ` : <b>${esc(m.verdict)}</b>` : m.kind === 'reponse' ? ` <span class="badge ${m.ok ? 'ok' : 'no'}">${m.ok ? 'Acceptée' : 'Refusée'}</span>` : ''} <small>${esc(jj(m.day))}</small></div>
  ${m.q && m.q !== m.eff ? `<div class="small muted">${esc(m.q)}</div>` : ''}${m.txt ? `<div class="adm-txt">${esc(m.txt)}</div>` : ''}${m.eff ? `<div class="small"><b>→ ${esc(m.eff)}</b></div>` : ''}</div>`;
function admMsgDialog(l) {
  dialog('Message de l’administration', l.map(admMsg).join(''), '<button class="btn pri" data-dact="close">Fermer</button>');
}
// Page « Mes demandes » : remplace le compteur de PA quand le MJ tient l'administration
function renderAdmCard(c) {
  const st = admSt(c); const r = st && ADM.openReq(jw.state, c.id); const a = c.adm; const log = a.log || [];
  return `<section class="card">
    <h2>Administration ${st?.day ? `<span class="tag">${esc(jj(st.day))}</span>` : ''}</h2>
    ${r ? `<div class="adm-msg"><div><b>${esc(ADM.REQ[r.type])}</b> <span class="badge">En cours de traitement</span></div>
        ${r.item ? `<div>${esc(r.item.name)}</div>` : ''}${r.txt ? `<div class="adm-txt">${esc(r.txt)}</div>` : ''}
        <div class="small muted">Déposée le ${esc(jj(r.day))}. Compte une semaine de jeu.</div>
        <div class="row" style="margin-top:6px"><button class="btn sm" data-act="adm-cancel" data-id="${esc(r.id)}">Retirer la demande</button></div></div>`
    : a.choix ? `<p style="margin-top:0"><b>Grande générosité</b> : l’administration te laisse choisir ta récompense.</p>
        <button class="btn pri" data-act="adm-pick" data-v="choix">${icon('gift')} Choisir ma récompense</button>`
    : `<div class="row"><button class="btn pri" data-act="adm-new" data-v="demander">${icon('gift')} Demander une récompense</button>
        <button class="btn" data-act="adm-pick" data-v="exiger">${icon('star')} Exiger une récompense</button>
        <button class="btn" data-act="adm-new" data-v="autre">${icon('send')} Autre requête</button></div>`}
    ${!st ? `<p class="small muted">${esc(jw.err ? 'Table injoignable : ' + jw.err : 'Connexion à la table…')}</p>` : ''}
    ${c.secCredit ? `<div class="row" style="margin-top:8px"><button class="btn sm gold" data-act="adm-free">${icon('plus')} Placer ${c.secCredit} rang(s) de talent secondaire offert(s)</button></div>` : ''}
    ${log.length ? `<h3>Courrier</h3>${log.slice().reverse().slice(0, ui.open.admlog ? 40 : 4).map(admMsg).join('')}
      ${log.length > 4 ? `<button class="btn sm ghost" data-act="toggle" data-key="admlog">${ui.open.admlog ? 'Réduire' : `Tout voir (${log.length})`}</button>` : ''}` : ''}
    ${rappel('adm', `<p>L'administration note tes missions en points d'administration (PA), mais ne te dit jamais ton total : le MJ le garde.</p>
      <p><b>Demander</b> : la récompense est tirée au hasard, au coût habituel. Acceptée si ton total est positif, parfois sinon.</p>
      <p><b>Exiger</b> : tu choisis la récompense, mais elle coûte le <b>double</b> et il faut avoir ces PA. Sinon, c'est non.</p>
      <p><b>Autre requête</b> : matériel, couverture, renseignement, levée d'un blâme… Le MJ répond librement.</p>
      <p>Une seule demande à la fois, traitée en une semaine de jeu.</p>`)}
  </section>`;
}
const RW_SUB = { arme: 'Précision et puissance augmentées, propriétés spéciales', armure: 'Protection +3, immunités', talisman: 'Un pouvoir au niveau 2', relique: 'Perle de pouvoir, plume de vol, diadème…', lieu: 'Planque, lieu de réunion, yacht', couverture: 'Un poste à responsabilité', servant: 'Contact, groupe, serviteur, familier…' };
// lim : le blâme pour lequel le personnage fait amende honorable
function admSend(type, item = null, lim = null) {
  const c = C(); const txt = type === 'autre';
  dialog(lim ? 'Faire amende honorable' : ADM.REQ[type], `${lim ? `<div class="adm-msg no"><b>${esc(lim.k)}</b><div class="adm-txt">${esc(lim.txt)}</div></div>` : ''}${item ? `<p style="margin-top:0"><b>${esc(item.name)}</b>${type === 'exiger' ? `<br><span class="small muted">Coût : ${2 * item.cost} PA (le double du coût habituel). Refusée si tu ne les as pas.</span>` : ''}</p>` : ''}
    <div class="field"><label for="adm-txt">${lim ? 'Ce que tu as fait, ou proposes de faire, pour réparer ta faute' : txt ? 'Ta requête' : 'Pourquoi tu la mérites (facultatif)'}</label><textarea id="adm-txt" rows="4" maxlength="800" placeholder="${lim ? 'Excuses, pénitence, service rendu…' : txt ? 'Une fausse carte de police, des renseignements sur…' : 'Adressé à l’administration, en y mettant les formes…'}"></textarea></div>`,
  '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="adm-go">Déposer</button>');
  const go = dlg.querySelector('#adm-go');
  go.onclick = async () => {
    const t = dlg.querySelector('#adm-txt').value.trim(); if (txt && !t) return toast(lim ? 'Dis comment tu répares ta faute' : 'Écris ta requête');
    go.disabled = true;
    try {
      await cloud.updateTable(c.table, (st) => ADM.addReq(st, c.id, { type, lim: lim && { k: lim.k, txt: lim.txt }, txt: lim ? `Amende honorable pour mon blâme (${lim.txt})\n${t}` : t, item: item && { id: item.id, name: item.name, ...(item.rw ? { rw: item.rw } : {}) } }));
      if (type === 'choix') { c.adm.choix = false; commit(false); }
      closeDlg(); render(); toast('Demande déposée');
    } catch (e) { go.disabled = false; toast(errText(e)); }
  };
}
// Formulaire d'une récompense matérielle, commun au joueur et au MJ ; rwRead relit les champs dans rw
function rwForm(rw, c, mj = false) {
  const sel = (f, lab, opts, val, cls = '') => `<div class="field ${cls}"><label>${lab}</label><select data-rw="${f}">${opts.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
  const txt = (f, lab, val, ph = '', list = null) => `<div class="field"><label>${lab}</label><input data-rw="${f}" maxlength="120" value="${esc(val || '')}" placeholder="${esc(ph)}" ${list ? 'list="rw-dl"' : ''}>${list ? `<datalist id="rw-dl">${list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</div>`;
  const chk = (f, n, on, pa, d = '') => `<label class="chk"><input type="checkbox" data-rw="${f}" ${on ? 'checked' : ''}> ${esc(n)} <span class="muted small">+${pa} PA${d ? ' · ' + esc(d) : ''}</span></label>`;
  const note = (t) => `<p class="small muted">${esc(t)}</p>`;
  let h = '';
  if (rw.k === 'arme') {
    h = `<div class="grid g2">${sel('base', 'Arme', RW.ARMES.map((w) => [w.n, w.n]), rw.base)}${sel('niv', 'Puissance', RW.NIVEAUX.map(([n, v, pa, g], i) => [i, `${n[0].toUpperCase() + n.slice(1)} : +${v} précision et puissance, ${pa} PA${g === 4 ? ' (supérieurs)' : g ? ` (grade ${g})` : ''}`]).filter((x) => mj || x[0] < 3), rw.niv || 0)}
      ${RW.canElem(rw) ? sel('elem', 'Élémentaire', [['', 'Non'], ...RW.ELEMENTS.map((x) => [x, `${x} (+10 PA)`])], rw.elem) : ''}
      ${sel('ind', 'Indépendante (se bat seule)', [['', 'Non'], ...RW.INDEP.map(([r, pa]) => [r, `talent ${L(r)} (+${pa} PA)`])], rw.ind)}
      ${sel('tue', 'Tueuse', [['', 'Non'], ...RW.TUEUSES.map(([n, pa]) => [n, `${n} (+${pa} PA)`])], rw.tue)}${txt('nom', 'Nom (facultatif)', rw.nom, 'Durandal…')}</div>
      ${chk('perm', 'Permanente', rw.perm, 20, 'toujours là, ne se renvoie pas')}${RW.canRapide(rw) ? chk('rapide', 'Rapide', rw.rapide, 10, 'attaque multiple') : ''}`;
  } else if (rw.k === 'armure') {
    h = `<div class="grid g2">${sel('base', 'Armure', R.ARMURES.map(([n, p]) => [n, `${n} (protection ${p + 3})`]), rw.base)}${txt('nom', 'Nom (facultatif)', rw.nom)}</div>${RW.ARMURE_OPT.map(([id, n, pa, d]) => chk('opt:' + id, n, rw.opt?.includes(id), pa, d)).join('')}`;
  } else if (rw.k === 'talisman') {
    const l = RW.talismans(c); const o = (acc) => l.filter((d) => R.powerAccessible(c, d) === acc).map((d) => `<option value="${esc(d.n)}" ${d.n === rw.pow ? 'selected' : ''}>${esc(d.n)} (${3 * R.powerUnitCost(c, d)} PA)</option>`).join('');
    h = `<div class="field"><label>Pouvoir contenu, au niveau 2</label><select data-rw="pow"><option value="">Choisir…</option><optgroup label="Pouvoirs accessibles">${o(true)}</optgroup>${mj ? `<optgroup label="Accès réservé">${o(false)}</optgroup>` : ''}</select></div>${rw.pow ? note(R.powerDef(rw.pow)?.s || '') : ''}`;
  } else if (rw.k === 'relique') {
    h = sel('id', 'Objet', [...RW.RELIQUES.map((x) => [x.id, `${x.n} (${x.pa} PA)`]), ...(mj ? [['autre', 'Objet inventé…']] : [])], rw.id)
      + (rw.id === 'autre' ? txt('nom', 'Nom', rw.nom) + txt('d', 'Effet', rw.d) : note(RW.RELIQUES.find((x) => x.id === rw.id)?.d || ''));
  } else if (rw.k === 'lieu') h = txt('txt', 'Lieu ou véhicule', rw.txt, 'Hangar, école privée, yacht…', RW.LIEUX) + note('Donne accès à l’endroit, sans autre avantage : les revenus vont à la hiérarchie.');
  else if (rw.k === 'couverture') h = txt('txt', 'Poste', rw.txt, 'Directeur d’un casino…', RW.COUVERTURES) + note('Le personnage peut profiter des moyens de l’établissement, en restant discret.');
  else if (rw.k === 'servant') {
    const d = RW.servantDef(rw.id);
    h = `<div class="grid g2">${sel('id', 'Serviteur', RW.servantsFor(c).map((x) => [x.id, `${x.n} (${x.pa} PA)`]), rw.id)}${txt('nom', d.ex ? 'Profession ou type' : 'Nom (facultatif)', rw.nom, d.ex ? d.ex[0] + '…' : '', d.ex || null)}</div>${note(d.d)}`;
  }
  const r = RW.restriction(rw, c);
  return h + (r ? `<p class="small">⚠ ${esc(r)}</p>` : '');
}
function rwRead(rw) {
  dlg.querySelectorAll('[data-rw]').forEach((el) => {
    const f = el.dataset.rw; const v = el.type === 'checkbox' ? el.checked : el.value;
    if (f.startsWith('opt:')) { const id = f.slice(4); rw.opt = (rw.opt || []).filter((x) => x !== id); if (v) rw.opt.push(id); } else rw[f] = f === 'niv' || (f === 'ind' && v) ? +v : v;
  });
  return RW.clean(rw);
}
// Le joueur décrit la récompense matérielle qu'il demande
function admRwDialog(type, k) {
  const c = C(); const rw = RW.blank(k, c); const m = type === 'exiger' ? 2 : 1;
  const draw = () => {
    dialog(RW.rwName(k), `<div class="adm-dec">${rwForm(rw, c)}</div><p><b>Coût : ${m * RW.price(rw, c)} PA</b>${m === 2 ? ' <span class="small muted">(le double du coût habituel)</span>' : ''}</p>`,
      '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="rw-ok">Continuer</button>');
    dlg.querySelectorAll('[data-rw]').forEach((el) => { el.onchange = () => { rwRead(rw); if (el.tagName === 'SELECT' || el.type === 'checkbox') draw(); }; });
    dlg.querySelector('#rw-ok').onclick = () => {
      rwRead(rw); const no = RW.missing(rw) || RW.restriction(rw, c); if (no) return toast(no);
      admSend(type, { id: 'rw', name: RW.label(rw, c), cost: RW.price(rw, c), rw });
    };
  };
  draw();
}
async function admPlayer(act, b, c) {
  switch (act) {
    case 'adm-new': return admSend(b.dataset.v);
    case 'adm-pick': {
      const type = b.dataset.v; const k = type === 'exiger' ? 2 : 1;
      return chooseList(type === 'exiger' ? 'Exiger une récompense' : 'Choisir une récompense', [...RW.RW.map(([rk, n]) => ({ rk, label: n + '…', sub: RW_SUB[rk] })), ...ADM.candidates(c).map((x) => ({ x, label: x.name, sub: `${ADM.catName(x.cat)} · ${k * x.cost} PA` }))], ({ x, rk }) => (rk ? admRwDialog(type, rk) : admSend(type, x)));
    }
    case 'adm-cancel': {
      if (!(await confirmDlg('Retirer la demande', 'Retirer cette demande avant la réponse ?'))) return;
      let choix = false;
      try {
        await cloud.updateTable(c.table, (st) => { const r = st.adm?.req?.[b.dataset.id]; if (r?.char !== c.id) return false; choix = r.type === 'choix'; delete st.adm.req[b.dataset.id]; });
        if (choix) { c.adm.choix = true; commit(false); }
        render();
      } catch (e) { toast(errText(e)); }
      return;
    }
    case 'adm-amende': { const l = c.limitations[+b.dataset.i]; return l && admSend('autre', null, l); }
    case 'adm-free': ui.mode = 'prog'; ui.tab = 'fiche'; localStorage.setItem('insmv.tab', 'fiche'); render(); return window.scrollTo(0, 0);
  }
}

// ---- Messagerie avec la hiérarchie (livre de base p. 92-93, messages.js) ----
// Une liste (contact et dossiers), puis un fil ou le formulaire. ui.chatWho : null (la liste), 'contact', 'new' ou l'id d'un dossier
// Sous couverture, les dossiers du vrai supérieur et de l'autre camp sont cachés, comme le reste
const chatDos = (c) => MSG.dossiers(jw.state, c.id).filter((d) => !couvert(c) || (d.sup !== c.superieur && R.supByName(d.sup)?.camp === R.typeOf(vue(c)).camp));
const chatN = (c, w) => MSG.unread(jw.state, c.id, w, 'mj', c.adm?.chatVu).length;
const chatNew = (c) => (admSt(c) ? ['contact', ...chatDos(c).map((d) => d.id)].reduce((n, w) => n + chatN(c, w), 0) : 0);
const chatCur = (c) => (['contact', 'new'].includes(ui.chatWho) || chatDos(c).some((d) => d.id === ui.chatWho) ? ui.chatWho : null);
const chatOpen = (w, form = {}) => { ui.chatWho = w; ui.chatForm = form; ui.chatDraft = ''; render(); };
const nbNew = (n) => (n ? ` <b class="chat-n">${n}</b>` : '');
const bub = (m, me, qui, more = '') => `<div class="bub ${me ? 'me' : ''} ${m.sign ? 'gd' : ''} ${m.rel ? 'rel' : ''}">${m.sign ? `<b class="bub-s">${esc(qui)}, en personne</b>` : ''}<div class="bub-t">${esc(m.txt)}</div><small>${esc([m.sign ? '' : qui, jj(m.day)].filter(Boolean).join(' · '))}</small>${more}</div>`;
const dosRow = (attrs, titre, sous, badge, cls = '') => `<button class="dos ${cls}" ${attrs}><span class="dos-t"><b>${titre}</b><small>${sous}</small></span>${badge}</button>`;
const dosTag = (k) => `<span class="dos-e ${k}">${MSG.STATUT[k]}</span>`;
const dosHead = (d, tag) => `<div class="dos-h"><div><b>${esc(d.objet)}</b><small>${esc([d.n && `Dossier ${d.n}`, MSG.service(d.sup), `Traitement ${MSG.TRAIT[d.trait].n.toLowerCase()}`].filter(Boolean).join(' · '))}</small></div>${tag}</div>`;
const optF = (l, v) => l.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
const chatTa = (label, rows = 2) => `<textarea id="chat-txt" rows="${rows}" maxlength="${MSG.LEN}" aria-label="${esc(label)}" placeholder="${esc(label)}…">${esc(ui.chatDraft || '')}</textarea>`;
const sendBtn = (l = 'Envoyer') => `<button class="btn pri" data-act="chat-send">${icon('send')} ${l}</button>`;
function chatHead(c) {
  const w = chatCur(c); if (w === 'contact') return '<div class="dos-h"><div><b>Mon contact</b><small>Discussion directe</small></div></div>';
  const d = MSG.dossier(jw.state, c.id, w); return dosHead(d, dosTag(MSG.statut(d, MSG.thread(jw.state, c.id, w))));
}
function chatLog(c) {
  const w = chatCur(c); const d = w !== 'contact' && MSG.dossier(jw.state, c.id, w);
  return MSG.thread(jw.state, c.id, w).map((m) => bub(m, m.from === 'pj', m.from === 'pj' ? '' : !d ? 'Mon contact' : m.sign ? d.sup : MSG.service(d.sup))).join('')
    || '<p class="chat-vide">Votre contact transmet les ordres de mission et reçoit les rapports. Écrivez-lui ici.</p>';
}
const CHAT_REGLE = `<p>D'habitude, tu parles à ton <b>contact</b> deux fois par mission : à l'ordre de mission, puis au rapport.</p>
  <p>Pour le reste, tu écris aux <b>services</b> d'un supérieur, pas à lui. Le MJ suit les règles du livre (p. 92-93) en secret : le dossier avance en quelques heures, jours, semaines ou mois… ou se perd. Il peut aussi être lu par d'autres. Une information importante passe mieux qu'une broutille ; ton grade et ta note comptent.</p>
  <p><b>Règles maison</b> : le traitement urgent donne +2 colonnes et plus de fuites, le confidentiel –2 colonnes et moins de fuites. Après une semaine sans réponse, tu peux relancer.</p>
  <p>Parler à un supérieur en l'invoquant, ou passer un message à l'autre camp : cela se joue à la table.</p>`;
function chatForm(c) {
  const f = ui.chatForm ||= {}; const own = vue(c).superieur; f.sup ??= own || ''; f.objet ||= MSG.OBJETS[0]; f.trait ||= 'ordinaire';
  return `<div class="chat-f"><div class="grid g2"><div class="field"><label for="chat-sup">Service destinataire</label><button class="btn dos-sup" id="chat-sup" data-act="chat-sup">${f.sup ? esc(MSG.service(f.sup)) : 'Choisir un service'}</button></div>
      <div class="field"><label for="chat-objet">Objet</label><select id="chat-objet" data-chatf="objet">${optF(MSG.OBJETS, f.objet)}</select></div></div>
    <fieldset class="traits"><legend>Traitement</legend>${Object.entries(MSG.TRAIT).map(([k, t]) => `<label><input type="radio" name="chat-trait" data-chatf="trait" value="${k}" ${k === f.trait ? 'checked' : ''}><span><b>${t.n}</b><small>${t.d}</small></span></label>`).join('')}</fieldset>
    <div class="field"><label for="chat-txt">Votre message</label>${chatTa('Exposez les faits', 5)}</div>
    <div class="row end"><button class="btn" data-act="chat-who">Annuler</button>${sendBtn('Déposer le dossier')}</div></div>`;
}
function chatPied(c) {
  const w = chatCur(c); if (w === 'contact') return `<div class="chat-s">${chatTa('Message à votre contact')}${sendBtn()}</div>`;
  const st = jw.state; const l = MSG.thread(st, c.id, w); const s = MSG.statut(MSG.dossier(st, c.id, w), l);
  if (s === 'clos') return '<p class="small muted">Ce dossier est clos. Ouvrez-en un autre pour toute nouvelle demande.</p>';
  if (s !== 'cours') return `<div class="chat-s">${chatTa('Répondre au service')}${sendBtn()}</div><div class="row end"><button class="btn sm" data-act="chat-clore">${icon('check')} Clore le dossier</button></div>`;
  const le = MSG.relanceLe(l);
  return `<p class="small muted">Votre dossier est entre les mains du service. ${le <= st.adm.day ? 'Sans réponse depuis une semaine, vous pouvez le relancer.' : `Relance possible à partir du ${esc(jj(le))}.`}</p>${le <= st.adm.day ? `<div class="row end"><button class="btn pri" data-act="chat-relance">${icon('send')} Relancer le service</button></div>` : ''}`;
}
function renderChat(c) {
  const st = admSt(c); const h = `<h2>Ma messagerie ${st?.day ? `<span class="tag">${esc(jj(st.day))}</span>` : ''}</h2>`;
  if (!admOn(c)) return `<section class="card">${h}<p>Le service ouvre quand ton personnage est à une table dont le MJ a activé l'administration.</p>${rappel('chat', CHAT_REGLE)}</section>`;
  if (!st) return `<section class="card">${h}<p class="muted">${esc(jw.err ? 'Table injoignable : ' + jw.err : 'Connexion à la table…')}</p></section>`;
  const w = chatCur(c); const back = `<button class="btn sm" data-act="chat-who">${icon('back')} Tous les messages</button>`;
  if (w === 'new') return `<section class="card"><h2>Ouvrir un dossier</h2>${chatForm(c)}</section>`;
  if (w) return `<section class="card">${h}${back}<div class="chat"><div id="chat-head">${chatHead(c)}</div>
    <div class="chat-l" id="chat-log" tabindex="0" aria-live="polite" aria-label="Échanges">${chatLog(c)}</div><div class="chat-f">${chatPied(c)}</div></div></section>`;
  const l = chatDos(c); const last = MSG.thread(jw.state, c.id, 'contact').at(-1);
  return `<section class="card">${h}
    ${dosRow('data-act="chat-who" data-v="contact"', `Mon contact${nbNew(chatN(c, 'contact'))}`, last ? esc(last.txt) : 'Ordres de mission et rapports', '')}
    <div class="dos-b"><h3>Mes dossiers</h3><button class="btn pri" data-act="chat-new">${icon('plus')} Ouvrir un dossier</button></div>
    ${l.map((d) => { const s = MSG.statut(d, MSG.thread(jw.state, c.id, d.id)); return dosRow(`data-act="chat-who" data-v="${esc(d.id)}"`, esc(d.objet) + nbNew(chatN(c, d.id)), esc([MSG.service(d.sup), d.n, jj(d.day)].filter(Boolean).join(' · ')), dosTag(s), s); }).join('') || '<p class="muted">Aucun dossier. Pour informer un supérieur ou lui demander quelque chose, écrivez à ses services.</p>'}
    ${rappel('chat', CHAT_REGLE)}
  </section>`;
}
// Après chaque affichage : la conversation est au dernier message, et marquée comme lue
function chatEnd() {
  const el = document.getElementById('chat-log'); if (!el) return;
  el.scrollTop = el.scrollHeight;
  if (ui.screen === 'mj') {
    const x = mjChatX(); const w = mjChatW(x); const last = x && w && MSG.lastId(table.current?.state, x.id, w, 'pj');
    if (last && table.reg && table.reg.vu?.[x.id]?.[w] !== last && ui.chatMark !== last) { ui.chatMark = last; table.adm((s, reg) => ADM.run(s, reg, MSG.seen(x.id, w))).catch(() => { ui.chatMark = null; }); }
    return;
  }
  const c = C(); if (!c?.adm || !admSt(c)) return;
  const w = chatCur(c); const last = w && MSG.lastId(jw.state, c.id, w, 'mj');
  if (last && c.adm.chatVu?.[w] !== last) { (c.adm.chatVu ||= {})[w] = last; commit(false); }
}
// Message reçu pendant qu'on écrit : seuls la conversation et son en-tête sont redessinés
function chatPatch() {
  const el = document.getElementById('chat-log'); if (!el) return;
  const mj = ui.screen === 'mj'; const x = mj ? mjChatX() : C(); if (!x || (!mj && !admSt(x)) || !(mj ? mjChatW(x) : chatCur(x))) return;
  el.innerHTML = mj ? mjChatLog(x) : chatLog(x);
  document.getElementById('chat-head').innerHTML = mj ? mjChatHead(x) : chatHead(x);
  chatEnd();
}
async function chatSend(b) {
  const ta = document.getElementById('chat-txt'); const txt = ta?.value.trim(); if (!txt) return toast('Écris ton message');
  const f = ui.chatForm ||= {}; const mj = ui.screen === 'mj'; let w; b.disabled = true;
  try {
    if (mj) {
      const x = mjChatX(); w = mjChatW(x); const all = w === 'contact' && document.getElementById('chat-all')?.checked;
      if (w === 'new') { const id = MSG.uid(); await table.adm((st, reg) => ADM.run(st, reg, MSG.ouvrir(x.id, { ...f, id, txt }))); ui.mjChatWho = id; } else await table.adm((st, reg) => ADM.run(st, reg, MSG.say(all ? admChars().map((y) => y.id) : [x.id], w, txt, w === 'contact' ? {} : f)));
      if (all) toast('Message envoyé à toute l’équipe');
    } else {
      const c = C(); w = chatCur(c); const id = MSG.uid();
      if (w === 'new' && !f.sup) return toast('Choisis un service');
      await cloud.updateTable(c.table, (st) => { if (w === 'contact') MSG.add(st, c.id, { from: 'pj', who: w, txt }); else if (w === 'new') MSG.deposer(st, c.id, { ...f, id, txt }); else MSG.repondre(st, c.id, w, txt); });
      if (w === 'new') { ui.chatWho = id; toast('Dossier déposé'); }
    }
    ui.chatDraft = ''; const t = document.getElementById('chat-txt'); if (t) t.value = '';
    if (w === 'contact') chatPatch(); else { ui.chatForm = {}; t?.blur(); render(); }
  } catch (e) { toast(errText(e)); } finally { b.disabled = false; const n = document.querySelector('[data-act="chat-send"]'); if (n) n.disabled = false; }
}
// camp : services de ce camp seulement ; sinon tous, ceux du camp « first » d'abord
const supPick = (camp, fn, first) => chooseList('Quel service ?', R.SUPERIEURS.filter((s) => !camp || s.camp === camp).sort((a, b) => (b.camp === first) - (a.camp === first) || a.n.localeCompare(b.n, 'fr')).map((s) => ({ s, label: MSG.service(s.n), sub: s.titre })), ({ s }) => fn(s.n));
async function chatAct(act, b) {
  const c = C();
  const op = async (fn) => { b.disabled = true; try { await cloud.updateTable(c.table, fn); render(); } catch (e) { b.disabled = false; toast(errText(e)); } };
  switch (act) {
    case 'chat-send': return chatSend(b);
    case 'chat-who': return chatOpen(b.dataset.v || null);
    case 'chat-new': return chatOpen('new');
    case 'chat-sup': return supPick(R.typeOf(vue(c)).camp, (n) => { if (couvert(c) && n === c.superieur) return toast('Lève d’abord ta couverture'); ui.chatForm.sup = n; render(); });
    case 'chat-relance': { const w = chatCur(c); await op((st) => MSG.relancer(st, c.id, w)); return toast('Le service est relancé'); }
    case 'chat-clore': { const w = chatCur(c); return op((st) => MSG.clore(st, c.id, w)); }
  }
}
// Côté MJ : une file pour toute l'équipe, puis les fils de chaque personnage. ui.mjChatWho : comme ui.chatWho
const mjChatX = () => { const l = admChars(); return l.find((x) => x.id === ui.mjChat) || l[0]; };
const mjChatW = (x) => (x && (ui.mjChatWho === 'contact' || (ui.mjChatWho === 'new' && ui.chatForm?.sup) || MSG.dossier(table.current.state, x.id, ui.mjChatWho)) ? ui.mjChatWho : null);
const MJ_E = { atraiter: 'À traiter', arrive: 'À toi de répondre', contact: 'Contact', route: 'En route', perdu: 'Perdu', classe: 'Arrivé' };
const mjTag = (e, due) => `<span class="dos-e ${e}">${e === 'route' ? `Arrive le ${esc(jj(due))}` : MJ_E[e]}</span>`;
const mjFuite = (f, more = '') => `<div class="small">Lu par <b>${esc(f.sup)}</b> (${MSG.FUITE[f.k]})${more}</div>`;
function mjChatHead(x) {
  const w = mjChatW(x); const nom = esc(x.c.nom || 'Sans nom');
  if (w === 'contact') return `<div class="dos-h"><div><b>${nom} et son contact</b><small>Discussion directe</small></div></div>`;
  const d = MSG.dossier(table.current.state, x.id, w); return `<div class="small muted">${nom}</div>${dosHead(d, d.close ? dosTag('clos') : '')}`;
}
function mjChatLog(x) {
  const st = table.current.state; const reg = table.reg; const w = mjChatW(x); const d = w !== 'contact' && MSG.dossier(st, x.id, w);
  return MSG.thread(st, x.id, w).map((m) => {
    if (m.from === 'mj') return bub(m, true, !d ? 'Contact' : m.sign ? d.sup : MSG.service(d.sup));
    const e = MSG.etat(m, st, reg); const r = reg?.msg?.[m.id]; const id = `data-id="${esc(m.id)}"`;
    return bub(m, false, x.c.nom || 'Sans nom', e === 'libre' ? '' : `<div class="bub-x">${e === 'atraiter' ? `<button class="btn sm pri" data-act="mj-chat-go" ${id}>${icon('die')} Traiter</button>`
      : `${mjTag(e, r.due)}${e === 'arrive' ? ` <button class="btn sm" data-act="mj-chat-file" ${id}>${icon('check')} Sans réponse</button>` : ''} <button class="btn sm ghost" data-act="mj-chat-go" ${id}>${icon('edit')} Revoir</button>`}
      ${(r?.fuites || []).map((f) => mjFuite(f)).join('')}</div>`);
  }).join('') || '<p class="chat-vide">Aucun échange. Tu peux écrire le premier : ordre de mission, nouvelles…</p>';
}
function mjChatPied(x, w) {
  const nom = x.c.nom || 'ce personnage'; const f = ui.chatForm ||= {};
  if (w === 'contact') return `<div class="chat-s">${chatTa(`Le contact écrit à ${nom}`)}${sendBtn()}</div>${admChars().length > 1 ? '<label class="chk"><input type="checkbox" id="chat-all"> À toute l’équipe (ordre de mission)</label>' : ''}`;
  const sup = w === 'new' ? f.sup : MSG.dossier(table.current.state, x.id, w).sup;
  return `${w === 'new' ? `<div class="field"><label for="chat-objet">Objet</label><select id="chat-objet" data-chatf="objet">${optF(MSG.OBJETS_MJ, f.objet ||= MSG.OBJETS_MJ[0])}</select></div>` : ''}
    <div class="field"><label for="chat-sign">Signature</label><select id="chat-sign" data-chatf="sign"><option value="">${esc(MSG.service(sup))}</option><option value="1" ${f.sign ? 'selected' : ''}>${esc(sup)}, en personne</option></select></div>
    <div class="chat-s">${chatTa(`Écrire à ${nom}`, 3)}${sendBtn()}</div>
    <div class="row"><label class="chk"><input type="checkbox" data-chatf="close" ${f.close ? 'checked' : ''}> Clore le dossier avec ce message</label>${w !== 'new' && !MSG.dossier(table.current.state, x.id, w).close ? `<span class="spacer"></span><button class="btn sm" data-act="mj-chat-clore">Clore sans écrire</button>` : ''}</div>`;
}
function mjChatCard() {
  const x = mjChatX(); if (!x) return '';
  const w = mjChatW(x); const st = table.current.state; const l = admChars();
  if (w) return `<section class="card" id="chat-card"><h2>Messagerie</h2><button class="btn sm" data-act="mj-chat-who">${icon('back')} Tous les messages</button><div class="chat">
    ${w === 'new' ? `<div class="dos-h"><div><b>${esc(MSG.service(ui.chatForm.sup))} à ${esc(x.c.nom || 'Sans nom')}</b><small>Nouveau courrier</small></div></div>` : `<div id="chat-head">${mjChatHead(x)}</div>
    <div class="chat-l" id="chat-log" tabindex="0" aria-live="polite" aria-label="Échanges">${mjChatLog(x)}</div>`}
    <div class="chat-f">${mjChatPied(x, w)}</div></div></section>`;
  const ordre = ['atraiter', 'arrive', 'contact', 'route'];
  const q = l.flatMap((y) => MSG.file(st, table.reg, y.id).map((f) => ({ ...f, x: y }))).sort((a, b) => ordre.indexOf(a.e) - ordre.indexOf(b.e) || (a.due || '').localeCompare(b.due || '') || a.m.at - b.m.at);
  const at = (id, v) => `data-act="mj-chat-who" data-id="${esc(id)}" data-v="${esc(v)}"`;
  return `<section class="card" id="chat-card"><h2>Messagerie</h2>
    ${q.map((f) => dosRow(at(f.x.id, f.who), `${esc(f.x.c.nom || 'Sans nom')} : ${f.d ? esc(f.d.objet) : 'message au contact'}`, esc(f.d ? [MSG.service(f.d.sup), f.d.trait !== 'ordinaire' && MSG.TRAIT[f.d.trait].n, f.m.rel && 'Relance', jj(f.m.day)].filter(Boolean).join(' · ') : f.m.txt), mjTag(f.e, f.due))).join('') || '<p class="muted">Rien à traiter.</p>'}
    <div class="dos-b"><h3>Tous les échanges</h3><button class="btn" data-act="mj-chat-new">${icon('plus')} Écrire à ${esc(x.c.nom || 'Sans nom')}</button></div>
    ${l.length > 1 ? `<div class="chat-w" role="group" aria-label="Personnages">${l.map((y) => `<button class="${y.id === x.id ? 'on' : ''}" aria-pressed="${y.id === x.id}" data-act="mj-chat-pj" data-id="${esc(y.id)}">${esc(y.c.nom || 'Sans nom')}${nbNew(MSG.attente(st, table.reg, y.id))}</button>`).join('')}</div>` : ''}
    ${dosRow(at(x.id, 'contact'), 'Contact', 'Discussion directe', '')}
    ${MSG.dossiers(st, x.id).map((d) => dosRow(at(x.id, d.id), esc(d.objet), esc([MSG.service(d.sup), d.n, jj(d.day)].filter(Boolean).join(' · ')), d.close ? dosTag('clos') : '', d.close ? 'clos' : '')).join('')}
    ${rappel('chatmj', `<p>Le joueur écrit aux services d'un supérieur. Il voit « En cours d'instruction », que son dossier soit en route, perdu ou pas encore traité.</p><p>« Traiter » applique la table du livre (p. 92-93) : test du facteur de communication, délai, puis fuites. Les PA de ton registre comptent. Tu peux tout corriger, ou décider sans dés. Écrire une réponse suffit aussi à régler le dossier.</p><p><b>Règles maison</b> : urgent, +2 colonnes et 2 chances sur 9 de fuite vers un allié du destinataire, autant vers un ennemi de son camp ; ordinaire, 1 sur 9 ; confidentiel, –2 colonnes et 1 sur 18. Une relance, après une semaine, se traite comme un nouveau message.</p><p>Un supérieur qui a lu un dossier peut écrire à son tour. Les ${MSG.MAX} derniers messages de chaque personnage sont gardés.</p>`)}
  </section>`;
}
// Sort d'un message : réglages du livre, jet, puis le MJ garde ou corrige
function mjTransmit(x, m) {
  const st = table.current.state; const d = MSG.dossier(st, x.id, m.who); const sup = R.supByName(d.sup); const day = st.adm.day; const old = table.reg.msg?.[m.id]; const o = old?.o || {};
  const s = { trait: o.trait || d.trait, dif: o.dif || MSG.difOf(x.c, sup), info: o.info || 0, dom: !!o.dom, jeu: !!o.jeu, infl: [...(o.infl || [])], pa: ADM.paOf(table.reg, x.id, x.c), res: old ? { ...old, fuites: [...(old.fuites || [])] } : null };
  const opt = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const draw = () => {
    const t = MSG.test(x.c, d.sup, s); const r = s.res;
    dialog(esc(MSG.service(d.sup)), `<div class="adm-msg"><b>${esc(x.c.nom || 'Sans nom')}</b> <small>${esc([d.objet, d.n].filter(Boolean).join(' · '))}</small><div class="adm-txt">${esc(m.txt)}</div></div>
      <div class="grid g2"><div class="field"><label for="mt-info">Information</label><select id="mt-info">${opt([[-4, 'Triviale (-4)'], [0, 'Ordinaire'], [2, 'Capitale (+2)']], s.info)}</select></div>
        <div class="field"><label for="mt-trait">Traitement</label><select id="mt-trait">${opt(Object.entries(MSG.TRAIT).map(([k, v]) => [k, v.n + (v.mod ? ` (${sgn(v.mod)})` : '')]), s.trait)}</select></div>
        <div class="field"><label for="mt-dif">Difficulté</label><select id="mt-dif">${opt(R.DIFFICULTES.filter((y) => y.s != null).map((y) => [y.k, y.n]), s.dif)}</select></div></div>
      <label class="chk"><input type="checkbox" id="mt-dom" ${s.dom ? 'checked' : ''}> Liée au domaine de ${esc(d.sup)} (+2)</label><label class="chk"><input type="checkbox" id="mt-jeu" ${s.jeu ? 'checked' : ''}> Liée au Grand Jeu (+2)</label>
      ${s.infl.map((f, i) => `<div class="trow"><div class="tn">${esc(f.n)} ${f.s > 0 ? 'accélère' : 'bloque'} le dossier</div><button class="btn sm" data-mt="del" data-i="${i}">Retirer</button></div>`).join('')}
      <div class="row" style="margin-top:8px"><button class="btn sm" data-mt="moins">${icon('x')} Un supérieur bloque</button><button class="btn sm" data-mt="plus">${icon('plus')} Un supérieur accélère</button></div>
      <p class="small muted">Facteur de communication ${t.com}. ${t.parts.map(([n, v]) => `${esc(n)} ${sgn(v)}`).join(', ')}. Seuil : <b>${t.seuil ?? 'impossible'}</b></p>
      ${r ? `<div class="adm-msg ${r.ok ? '' : 'no'}">${r.dice ? `Dés : ${r.dice.join(' ')}. ` : ''}<b>${r.ok ? `Le dossier arrive${r.delai ? ` en ${esc(r.delai)}` : ` le ${esc(jj(r.due))}`}` : 'Le dossier est perdu'}</b>${r.fuites.map((f, i) => mjFuite(f, ` <button class="btn sm" data-mt="nofuite" data-i="${i}">Retirer</button>`)).join('') || '<div class="small">Aucune fuite</div>'}<button class="btn sm" data-mt="fuite" style="margin-top:6px">${icon('plus')} Ajouter une fuite</button></div>
        <div class="grid g2"><div class="field"><label for="mt-ok">Ta décision</label><select id="mt-ok">${opt([['1', 'Il arrive'], ['', 'Il est perdu']], r.ok ? '1' : '')}</select></div>${r.ok ? `<div class="field"><label for="mt-due">Date d'arrivée</label><input type="date" id="mt-due" value="${esc(r.due || day)}"></div>` : ''}</div>` : ''}`,
    `${r ? '' : '<button class="btn" data-mt="libre">Décider sans dés</button>'}<button class="btn ${r ? '' : 'pri'}" data-mt="roll">${icon('die')} ${r ? 'Relancer' : 'Lancer les dés'}</button>${r ? '<button class="btn pri" data-mt="ok">Enregistrer</button>' : ''}`);
    const on = (id, fn) => { const el = dlg.querySelector(id); if (el) el.onchange = () => { fn(el); draw(); }; };
    on('#mt-info', (e) => { s.info = +e.value; }); on('#mt-trait', (e) => { s.trait = e.value; }); on('#mt-dif', (e) => { s.dif = e.value; }); on('#mt-dom', (e) => { s.dom = e.checked; }); on('#mt-jeu', (e) => { s.jeu = e.checked; });
    on('#mt-ok', (e) => { s.res.ok = !!e.value; s.res.due = e.value ? s.res.due || day : null; s.res.delai = ''; }); on('#mt-due', (e) => { s.res.due = e.value || day; s.res.delai = ''; });
    const pick = (titre, l, fn) => chooseList(titre, l.map((y) => ({ y, label: y.n, sub: `${y.titre} · communication ${SUP_HIER[y.n]?.com ?? 0}` })), ({ y }) => { fn(y); draw(); });
    dlg.querySelectorAll('[data-mt]').forEach((b) => { b.onclick = async () => {
      const k = b.dataset.mt;
      if (k === 'del') { s.infl.splice(+b.dataset.i, 1); return draw(); }
      if (k === 'nofuite') { s.res.fuites.splice(+b.dataset.i, 1); return draw(); }
      if (k === 'roll') { s.res = MSG.transmit(x.c, d.sup, s, day); return draw(); }
      if (k === 'libre') { s.res = { ok: true, mr: null, due: day, delai: '', fuites: [] }; return draw(); }
      if (k === 'fuite') return pick('Qui a lu le dossier ?', R.SUPERIEURS.filter((y) => y.n !== d.sup), (y) => s.res.fuites.push({ k: y.camp === sup.camp ? 1 : 2, sup: y.n }));
      if (k === 'ok') {
        const { trait, dif, info, dom, jeu, infl } = s; b.disabled = true;
        try { await admRun(MSG.fate(m.id, { ...s.res, done: false, o: { trait, dif, info, dom, jeu, infl } })); closeDlg(); render(); toast(s.res.ok ? `Arrivée le ${jj(s.res.due)}` : 'Dossier perdu : le joueur n’en sait rien'); } catch (e) { b.disabled = false; toast(errText(e)); }
        return;
      }
      pick(k === 'plus' ? 'Qui accélère le dossier ?' : 'Qui bloque le dossier ?', R.SUPERIEURS.filter((y) => (y.camp === sup.camp || ['Mathias', 'Janus', 'Valefor'].includes(y.n)) && y.n !== d.sup), (y) => s.infl.push({ n: y.n, s: k === 'plus' ? 1 : -1 }));
    }; });
  };
  draw();
}
function mjChatAct(act, b) {
  const x = mjChatX(); if (!x) return;
  const set = (id, w, form = {}) => { ui.mjChat = id; ui.mjChatWho = w; ui.chatForm = form; ui.chatDraft = ''; render(); };
  switch (act) {
    case 'mj-chat-pj': return set(b.dataset.id, null);
    case 'mj-chat-who': return set(b.dataset.id || x.id, b.dataset.v || null);
    case 'mj-chat-new': return supPick('', (sup) => set(x.id, 'new', { sup }), R.typeOf(x.c).camp);
    case 'mj-chat-clore': return admRun(MSG.fermer(x.id, mjChatW(x)));
    case 'mj-chat-file': return admRun(MSG.classer(b.dataset.id));
    case 'mj-chat-go': { const m = MSG.chat(table.current.state, x.id).find((y) => y.id === b.dataset.id); return m && mjTransmit(x, m); }
  }
}

// ---- Côté MJ : onglet « Administration » d'une table ----
const admChars = () => table.characters().filter((x) => ADM.admType(x.c) && x.c.creation !== 'crea');
const admReg = (x) => table.reg?.chars?.[x.id] || null;
const admReqs = () => Object.entries(table.current?.state?.adm?.req || {}).map(([id, r]) => ({ id, ...r })).sort((a, b) => a.at - b.at);
const admAlerts = () => (table.current?.state?.adm?.on && table.reg ? admChars().flatMap((x) => ADM.alerts(x.c, table.current.state, admReg(x)).map((a) => ({ ...a, x }))) : []);
const admCount = () => (table.current?.state?.adm?.on ? admReqs().filter((r) => !table.reg?.dec?.[r.id]).length + admAlerts().length + admChars().reduce((n, x) => n + (table.reg ? MSG.attente(table.current.state, table.reg, x.id) : 0), 0) : 0);
const paTxt = (n) => `${n > 0 ? '+' : ''}${n}`;
async function admRun(op, msg) { const r = await table.adm((st, reg) => ADM.run(st, reg, op)); render(); if (msg) toast(msg); return r; }
function renderAdm() {
  const st = table.current.state; const list = admChars();
  if (!st.adm?.on) {
    return `<section class="card"><h2>Administration</h2>
      <p style="margin-top:0">Tiens toi-même les points d'administration, comme le demande le livre (p. 93-95) : les joueurs ne voient plus leur total et passent par des <b>demandes</b>.</p>
      <ul class="small"><li>Les PA déjà gagnés sont repris dans ton registre, que toi seul peux lire.</li><li>Dans leur portail, la page « Mes demandes » remplace le compteur et le mode PA.</li><li>Humains, renégats, psioniques et païens gardent le mode PA habituel.</li></ul>
      <button class="btn pri" data-act="mj-adm-on">${icon('check')} Activer l'administration</button></section>`;
  }
  if (!table.reg) return '<section class="card"><p>Ouverture du registre…</p></section>';
  const day = st.adm.day; const al = admAlerts(); const reqs = admReqs();
  const nom = (id) => esc(charName(id) || 'Fiche retirée de la table');
  return `<div class="lst">
  <section class="card">
    <h2>Date de la campagne <span class="tag">${esc(jj(day))}</span></h2>
    <div class="row"><input type="date" class="inp" id="adm-day" value="${esc(day)}" style="max-width:170px" aria-label="Date de la campagne">
      <button class="btn sm" data-act="mj-adm-day" data-v="1">+1 jour</button><button class="btn sm" data-act="mj-adm-day" data-v="7">+1 semaine</button><button class="btn sm" data-act="mj-adm-day" data-v="m">+1 mois</button>
      <span class="spacer"></span><button class="btn pri" data-act="mj-adm-mission" ${list.length ? '' : 'disabled'}>${icon('flag')} Fin de mission</button></div>
    ${rappel('admj', 'Une demande met une semaine de jeu à être traitée : quand tu avances la date, les réponses prêtes partent toutes seules. La date sert aussi à compter les durées demandées pour monter en grade. Les joueurs la voient.', 'Aide')}
  </section>
  ${al.length ? `<section class="card"><h2>À régler <span class="tag">${al.length}</span></h2>${al.map((a, i) => `<div class="trow"><div class="tn"><b>${esc(a.x.c.nom || 'Sans nom')}</b><br><small>${esc(a.txt)}</small></div>
      <button class="btn sm pri" data-act="mj-adm-alert" data-i="${i}">${{ avert: 'Avertir', lever: 'Lever', grade: 'Promouvoir' }[a.k]}</button></div>`).join('')}</section>` : ''}
  <section class="card" id="req-card"><h2>Demandes <span class="tag">${reqs.length || 'aucune'}</span></h2>
    ${reqs.map((r) => { const d = table.reg.dec?.[r.id]; return `<div class="adm-msg"><div><b>${nom(r.char)}</b> · ${esc(ADM.REQ[r.type])} <small>${esc(jj(r.day))}</small></div>
      ${r.item ? `<div>${esc(r.item.name)}</div>` : ''}${r.txt ? `<div class="adm-txt">${esc(r.txt)}</div>` : ''}
      ${d ? `<div class="small"><span class="badge ${d.ok ? 'ok' : 'no'}">${d.ok ? 'Acceptée' : 'Refusée'}</span> ${d.ok && d.grant?.name ? esc(d.grant.name) + ' · ' : ''}${d.ok ? `${d.cost} PA · ` : ''}part le ${esc(jj(d.due))}</div>` : ''}
      <div class="row" style="margin-top:6px"><button class="btn sm ${d ? '' : 'pri'}" data-act="mj-adm-req" data-id="${esc(r.id)}" ${mjCharById(r.char) ? '' : 'disabled'}>${icon('edit')} ${d ? 'Modifier' : 'Traiter'}</button>${d ? `<button class="btn sm" data-act="mj-adm-send" data-id="${esc(r.id)}">${icon('send')} Envoyer maintenant</button>` : ''}</div></div>`; }).join('') || '<div class="empty">Les demandes des joueurs arrivent ici.</div>'}
  </section>
  ${mjChatCard()}
  <section class="card"><h2>Registre <span class="tag">secret</span></h2>
    ${list.map((x) => { const r = admReg(x); const pa = ADM.paOf(table.reg, x.id, x.c); const open = ui.open['adm-' + x.id]; const sup = R.supByName(x.c.superieur);
      return `<div class="adm-pj"><div class="trow"><div class="tn"><b>${esc(x.c.nom || 'Sans nom')}</b><br><small>${esc(supLine(x.c))} · invocation ${sgn(R.invocPaMod(pa))}</small></div><span class="pill">PA <b>${pa}</b></span></div>
      ${ADM.sanctions(x.c, st).map((l, i) => `<div class="trow adm-sanct"><div class="tn small"><span class="badge ${l.k === 'Blâme' ? 'no' : ''}">${esc(l.k)}</span> ${esc(l.txt)}${l.wait ? ' <span class="muted">(pas encore reçu par le joueur)</span>' : ''}</div><button class="btn sm" data-act="mj-adm-lift" data-id="${esc(x.id)}" data-i="${i}">Lever</button></div>`).join('')}
      <div class="row"><button class="btn sm pri" data-act="mj-adm-give" data-id="${esc(x.id)}">${icon('gift')} Récompenser</button><button class="btn sm" data-act="mj-adm-adjust" data-id="${esc(x.id)}">${icon('edit')} Corriger</button><button class="btn sm" data-act="mj-adm-punish" data-id="${esc(x.id)}">${icon('warn')} Sanctionner</button>
        <button class="btn sm ghost" data-act="toggle" data-key="adm-${esc(x.id)}">${icon('list')} Historique</button></div>
      ${open ? `<div class="small">${(r?.log || []).slice().reverse().slice(0, 60).map((e) => `<div class="trow"><div class="tn">${esc(e.label)} <span class="muted">${esc(jj(e.day))}</span></div><b>${paTxt(e.n)}</b></div>`).join('')}<div class="trow"><div class="tn">Repris de la fiche</div><b>${r ? r.init : pa}</b></div></div>` : ''}</div>`; }).join('') || '<div class="empty">Aucun ange ni démon à cette table.</div>'}
    <div class="row" style="margin-top:10px"><span class="spacer"></span><button class="btn sm ghost" data-act="mj-adm-off">Désactiver</button></div>
  </section></div>`;
}
// Fin de mission : une évaluation par personnage ; le joueur ne reçoit que le verdict et le mot
function admMission() {
  const list = admChars();
  dialog('Fin de mission', `<div class="field"><label for="am-nom">Mission</label><input id="am-nom" maxlength="80" placeholder="Nom de la mission"></div>
    ${list.map((x) => { const sup = R.supByName(x.c.superieur); return `<div class="adm-ev" data-ev="${esc(x.id)}"><b>${esc(x.c.nom || 'Sans nom')}</b> <span class="small muted">${esc(sup ? sup.n : '')}</span>
      <div class="grid g3"><div class="field"><label>Verdict</label><select data-f="verdict"><option value="">Pas noté</option>${ADM.VERDICTS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
        <div class="field"><label>PA de mission</label><input type="number" data-f="pa" value="0" min="-3" max="3"></div>
        <div class="field"><label>Avis du supérieur</label><select data-f="sup">${[2, 1, 0, -1, -2].map((n) => `<option value="${n}" ${n ? '' : 'selected'}>${paTxt(n)}</option>`).join('')}</select></div></div>
      ${sup?.promo ? `<div class="grid g3"><div class="field"><label>Promotion</label><input type="number" data-f="promo" value="0"></div><p class="small muted adm-promo">${esc(sup.promo)}</p></div>` : ''}
      <div class="field"><label>Mot au joueur (facultatif)</label><input data-f="txt" maxlength="300"></div></div>`; }).join('')}
    <p class="small muted">Le joueur ne voit que le verdict et ton mot, jamais les PA. L'avis du supérieur est le plus souvent 0.</p>`,
  '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="am-ok">Enregistrer et envoyer</button>');
  dlg.querySelectorAll('[data-f="verdict"]').forEach((s) => { s.onchange = () => { s.closest('[data-ev]').querySelector('[data-f="pa"]').value = ADM.VERDICTS.find((v) => v[0] === s.value)?.[2] ?? 0; }; });
  const ok = dlg.querySelector('#am-ok');
  ok.onclick = async () => {
    const rows = [...dlg.querySelectorAll('[data-ev]')].map((d) => { const v = (f) => d.querySelector(`[data-f="${f}"]`)?.value || ''; return { id: d.dataset.ev, verdict: v('verdict'), pa: +v('pa') || 0, sup: +v('sup') || 0, promo: +v('promo') || 0, txt: v('txt').trim() }; }).filter((r) => r.verdict);
    if (!rows.length) return toast('Donne au moins un verdict');
    ok.disabled = true;
    try { await admRun(ADM.mission(dlg.querySelector('#am-nom').value.trim() || 'Mission', rows)); closeDlg(); render(); toast('Verdicts envoyés'); } catch (e) { ok.disabled = false; toast(errText(e)); }
  };
}
// Traiter une demande : l'appli applique la règle et tire les dés, le MJ garde la main sur tout
// Sans demande (x donné) : récompense offerte par le MJ, gratuite sauf s'il indique un coût
function admDecide(reqId, x0 = null) {
  const r = x0 ? { type: 'don', char: x0.id } : table.current.state.adm.req?.[reqId]; const x = x0 || (r && mjCharById(r.char)); if (!x) return;
  const don = r.type === 'don';
  const c = x.c; const pa = ADM.paOf(table.reg, x.id, c); const cands = ADM.candidates(c);
  const known = (id) => cands.find((k) => k.id === id);
  const k2 = r.type === 'exiger' ? 2 : 1;
  const itemCost = known(r.item?.id)?.cost ?? (r.item?.rw ? RW.price(r.item.rw, c) : null);
  const s = don ? { ok: true, cat: '', eff: 'rw:' + (R.typeOf(c).camp === 'demon' ? 'servant' : 'arme'), cost: 0, txt: '', poss: '' } : (ui.admS ||= {})[reqId] ||= table.reg.dec?.[reqId]?.s || (() => { // mêmes dés si on rouvre la fenêtre
    const o = { ok: true, cat: '', eff: '', cost: 0, txt: '', poss: '' };
    if (r.type === 'demander') { o.d6 = 1 + Math.floor(Math.random() * 6); o.ok = ADM.askOk(pa, o.d6); roll(o); }
    if (r.lim) { const i = c.limitations.findIndex((l) => l.k === r.lim.k && l.txt === r.lim.txt); if (i >= 0) o.eff = 'lim|' + i; } // amende honorable
    if (r.item) { const k = known(r.item.id); o.eff = k ? k.id : ''; o.cost = k ? k2 * k.cost : 0; o.ok = !!k && (r.type !== 'exiger' || ADM.demandOk(pa, k.cost));
      if (r.item.rw) { o.rw = structuredClone(r.item.rw); o.eff = 'rw:' + o.rw.k; o.cost = k2 * itemCost; o.ok = r.type !== 'exiger' || ADM.demandOk(pa, itemCost); } }
    return o;
  })();
  function byCat(o, k) { o.rw = null; o.eff = k ? k.id : o.cat === 'choix' ? 'choix' : 'rw:' + ADM.LIBRES[o.cat]; o.cost = k ? k.cost : o.cat === 'choix' ? 0 : RW.price(rwOf(o), c); }
  function rwOf(o) { const k = o.eff.startsWith('rw:') ? o.eff.slice(3) : ''; if (!k) return null; if (o.rw?.k !== k) o.rw = RW.blank(k, c); return o.rw; }
  function roll(o) { const w = ADM.rollReward(cands); o.d66 = w.d; o.cat = w.cat; byCat(o, known(w.id)); }
  const livre = () => { const rw = rwOf(s); return rw ? RW.price(rw, c) : known(s.eff)?.cost ?? null; }; // coût du livre
  const regle = r.type === 'demander' ? (pa >= 0 ? 'Total non négatif : acceptée d’office, sauf veto.' : `d6 secret : ${s.d6}. ${ADM.askOk(pa, s.d6) ? 'Acceptée' : 'Refusée'} (refus si le dé est inférieur à ${-pa}).`)
    : r.type === 'exiger' ? (itemCost != null ? `Il faut ${2 * itemCost} PA : ${ADM.demandOk(pa, itemCost) ? 'acceptée' : 'refusée'}.` : 'Amélioration devenue impossible (maximum du grade atteint).')
    : don ? 'Récompense offerte, sans demande du joueur. Gratuite, sauf si tu indiques un coût en PA.'
    : r.type === 'choix' ? 'Grande générosité (66) : récompense choisie par le joueur, au coût habituel.' : 'Pas de règle : à toi de juger.';
  const opt = (v, n) => `<option value="${esc(v)}" ${v === s.eff ? 'selected' : ''}>${esc(n)}</option>`;
  const read = () => { const v = (id) => dlg.querySelector(id)?.value; s.txt = v('#ad-txt') ?? s.txt; s.poss = v('#ad-poss') ?? s.poss; const rw = rwOf(s); if (rw) rwRead(rw); s.cost = +(v('#ad-cost') ?? s.cost) || 0; };
  const draw = () => {
    const cats = [...new Set(cands.map((k) => k.cat))].filter((k) => r.type !== 'demander' || !s.cat || k === s.cat);
    const rw = s.ok ? rwOf(s) : null; const prix = livre();
    dialog(ADM.REQ[r.type], `<div class="adm-dec"><p style="margin-top:0"><b>${esc(c.nom || 'Sans nom')}</b> · total <b>${pa} PA</b>${r.item ? `<br>${esc(r.item.name)}` : ''}</p>${r.txt ? `<div class="adm-msg"><div class="adm-txt">${esc(r.txt)}</div></div>` : ''}
      <p class="small">${esc(regle)}</p>
      ${don ? '' : `<div class="seg" style="margin-bottom:10px"><button data-ad="ok" class="${s.ok ? 'on' : ''}">Accepter</button><button data-ad="no" class="${s.ok ? '' : 'on'}">Refuser</button></div>`}
      ${s.ok ? `${r.type === 'demander' ? `<div class="field"><label for="ad-cat">Récompense tirée (d66 : ${s.d66})</label><div class="row"><select id="ad-cat" style="flex:1">${ADM.CATS.map(([d, k, n]) => `<option value="${k}" ${k === s.cat ? 'selected' : ''}>${d} · ${esc(n)}</option>`).join('')}</select><button class="btn sm" data-ad="roll">${icon('die')} Relancer</button></div></div>` : ''}
        <div class="grid g2"><div class="field"><label for="ad-eff">Effet sur la fiche</label><select id="ad-eff">
          ${opt('', 'Aucun (à jouer en partie)')}<optgroup label="Objets, avantages et serviteurs">${RW.RW.map(([k, n]) => opt('rw:' + k, n)).join('')}${opt('poss', 'Autre possession (texte libre)')}</optgroup>${s.cat === 'choix' ? opt('choix', 'Le joueur choisit sa récompense') : ''}
          ${r.type === 'autre' ? c.limitations.map((l, i) => opt('lim|' + i, `Lever : ${l.k}, ${l.txt.slice(0, 60)}`)).join('') : ''}
          ${cats.map((k) => `<optgroup label="${esc(ADM.catName(k))}">${cands.filter((y) => y.cat === k).map((y) => opt(y.id, `${y.name} (${k2 * y.cost} PA)`)).join('')}</optgroup>`).join('')}</select></div>
        <div class="field"><label for="ad-cost">PA dépensés${prix != null ? ` (livre : ${prix}${k2 === 2 ? ` × 2 = ${2 * prix}` : ''})` : ''}</label><input id="ad-cost" type="number" min="0" value="${s.cost}"></div></div>
        ${rw ? rwForm(rw, c, true) : ''}
        ${s.eff === 'poss' ? `<div class="field"><label for="ad-poss">Ce qu'il reçoit</label><input id="ad-poss" maxlength="200" value="${esc(s.poss)}" placeholder="Un dossier compromettant, une dette effacée…"></div>` : ''}
        ${s.cost > 0 && pa > -5 && pa - s.cost <= -5 ? `<p class="small">⚠ Total après dépense : ${pa - s.cost} PA. Un avertissement suivra.</p>` : ''}` : ''}
      <div class="field"><label for="ad-txt">${don ? 'Mot' : 'Réponse'} au joueur (facultatif)</label><textarea id="ad-txt" rows="3" maxlength="800">${esc(s.txt)}</textarea></div></div>`,
    don ? '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="ad-now">Envoyer</button>' : `<button class="btn" id="ad-now">Envoyer maintenant</button><button class="btn pri" id="ad-ok">Répondre dans une semaine</button>`);
    dlg.querySelectorAll('[data-ad]').forEach((b) => { b.onclick = () => { read(); if (b.dataset.ad === 'roll') roll(s); else s.ok = b.dataset.ad === 'ok'; draw(); }; });
    const on = (id, fn) => { const el = dlg.querySelector(id); if (el) el.onchange = () => { read(); fn(el.value); draw(); }; };
    on('#ad-cat', (v) => { s.cat = v; byCat(s, cands.find((y) => y.cat === v)); });
    const auto = () => { if (!don) s.cost = k2 * (livre() || 0); };
    on('#ad-eff', (v) => { s.eff = v; auto(); });
    dlg.querySelectorAll('[data-rw]').forEach((el) => { el.onchange = () => { const p = livre(); read(); if (livre() !== p) auto(); draw(); }; });
    on('#ad-cost', () => {});
    const go = (now) => async (e) => {
      read();
      if (s.ok && s.eff === 'poss' && !s.poss.trim()) return toast('Décris ce qu’il reçoit');
      const rw2 = s.ok ? rwOf(s) : null; if (rw2 && RW.missing(rw2)) return toast(RW.missing(rw2));
      if (don && !s.eff && !s.txt.trim()) return toast('Choisis une récompense');
      const lim = s.eff.startsWith('lim|') ? c.limitations[+s.eff.slice(4)] : null; const k = known(s.eff);
      const grant = !s.ok ? null : k ? { ...k, cost: undefined, id: undefined, cat: undefined } : lim ? { kind: 'limoff', k: lim.k, txt: lim.txt, name: ADM.leve(lim.k) }
        : rw2 ? { kind: 'poss', txt: RW.label(rw2, c), name: RW.label(rw2, c), rw: rw2 }
        : s.eff === 'poss' ? { kind: 'poss', txt: s.poss.trim(), name: s.poss.trim() } : s.eff === 'choix' ? { kind: 'choix', name: 'Au choix du joueur' } : null;
      const dec = { ok: s.ok, cost: s.ok ? Math.max(0, s.cost) : 0, grant, txt: s.txt.trim(), s: { ...s } };
      e.target.disabled = true;
      try { const sent = await admRun(don ? ADM.gift(x.id, dec) : now ? ADM.answer(reqId, dec) : ADM.prepare(reqId, dec)); if (!don) delete ui.admS[reqId]; closeDlg(); render(); toast(don ? 'Récompense envoyée' : now || sent ? 'Réponse envoyée' : 'Réponse prête : elle partira une semaine après la demande'); } catch (er) { e.target.disabled = false; toast(errText(er)); }
    };
    if (!don) dlg.querySelector('#ad-ok').onclick = go(false);
    dlg.querySelector('#ad-now').onclick = go(true);
  };
  draw();
}
// Sanction décidée par le MJ : tirée dans la table du livre (avertissement d66, blâme du supérieur d6) ou écrite librement.
// k0 : sanction proposée par une alerte, déjà tirée
function admPunish(x, k0 = '') {
  const sup = R.supByName(x.c.superieur); const blames = SUP_HIER[sup?.n]?.blames;
  let k = k0 || (sup ? 'Blâme' : 'Avertissement');
  const tirer = () => {
    if (k === 'Avertissement') return d66Row(HIERARCHIE.avertissements.table, d66())?.effet || '';
    return blames[Math.floor(Math.random() * 6)] || 'au choix du supérieur';
  };
  const AIDE = { Avertissement: 'À lever quand le total remonte à 0 PA : l’appli te le rappellera s’il était descendu à -5.', 'Blâme': 'À lever quand le personnage a fait amende honorable. Il peut te le demander depuis son portail.', 'Mesure disciplinaire': 'Pas de table dans le livre : à toi d’en fixer l’effet et la durée.' };
  dialog(`Sanctionner : ${esc(x.c.nom || 'Sans nom')}`, `<div class="field"><label for="ap-k">Sanction</label><select id="ap-k">${ADM.SANCTIONS.map((y) => `<option ${y === k ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div class="field"><label for="ap-txt">Effet inscrit sur la fiche</label><textarea id="ap-txt" rows="4" maxlength="500" placeholder="Quel interdit, quelle peur, quelle corvée…"></textarea></div>
    <p class="small muted" id="ap-aide"></p>`,
  `<button class="btn" id="ap-roll">${icon('die')} <span></span></button><button class="btn pri" id="ap-ok">Envoyer</button>`);
  const ta = dlg.querySelector('#ap-txt'); const ok = dlg.querySelector('#ap-ok'); const rb = dlg.querySelector('#ap-roll'); let tire = '';
  const maj = () => {
    dlg.querySelector('#ap-aide').textContent = AIDE[k];
    rb.hidden = !(k === 'Avertissement' || (k === 'Blâme' && blames));
    rb.querySelector('span').textContent = k === 'Blâme' ? 'Tirer (d6)' : 'Tirer (d66)';
  };
  rb.onclick = () => { ta.value = tire = tirer(); };
  dlg.querySelector('#ap-k').onchange = (e) => { k = e.target.value; if (ta.value === tire) ta.value = tire = ''; maj(); }; // un texte écrit à la main est gardé
  maj(); if (k0) rb.onclick();
  ok.onclick = async () => {
    let txt = ta.value.trim(); if (!txt) return toast('Tire ou écris l’effet de la sanction');
    if (k === 'Blâme' && sup && !txt.startsWith(sup.n)) txt = `${sup.n} : ${txt}`;
    ok.disabled = true;
    try { await admRun(ADM.notify(x.id, { kind: 'sanction', titre: k === 'Blâme' ? `Blâme${sup ? ` de ${sup.n}` : ''}` : k === 'Avertissement' ? 'Avertissement de l’administration' : k, grant: { kind: 'lim', k, txt } })); closeDlg(); render(); toast('Sanction envoyée'); } catch (e) { ok.disabled = false; toast(errText(e)); }
  };
}
function admAdjust(x) {
  dialog(`Corriger les PA : ${esc(x.c.nom || 'Sans nom')}`, `<div class="grid g2"><div class="field"><label for="aj-n">PA à ajouter ou retirer</label><input id="aj-n" type="number" value="1"></div><div class="field"><label for="aj-l">Raison</label><input id="aj-l" maxlength="120" placeholder="Critère de promotion, oubli…"></div></div>
    <p class="small muted">Total actuel : ${ADM.paOf(table.reg, x.id, x.c)} PA. Le joueur n'est pas prévenu.</p>`, '<button class="btn" data-dact="close">Annuler</button><button class="btn pri" id="aj-ok">Enregistrer</button>');
  const ok = dlg.querySelector('#aj-ok');
  ok.onclick = async () => {
    const n = Math.trunc(+dlg.querySelector('#aj-n').value); if (!n) return toast('Combien de PA ?');
    ok.disabled = true;
    try { await admRun(ADM.adjustPA(x.id, n, dlg.querySelector('#aj-l').value.trim() || 'Correction du MJ')); closeDlg(); render(); } catch (e) { ok.disabled = false; toast(errText(e)); }
  };
}
async function admSetDay(day) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return render();
  const n = await admRun(ADM.setDay(day)); toast(n ? `${jj(day)} : ${n} réponse(s) envoyée(s)` : jj(day));
}
async function admMJ(act, b) {
  const x = mjCharById(b.dataset.id); const adm = table.current?.state?.adm;
  switch (act) {
    case 'mj-adm-on':
      if (!(await confirmDlg('Activer l’administration', 'Les anges et démons de la table ne verront plus leurs PA et passeront par des demandes. Leur total actuel est repris dans ton registre.'))) return;
      await table.adm((st, reg) => ADM.enable(st, reg, todayISO())); render(); return toast('Administration activée');
    case 'mj-adm-off':
      if (!(await confirmDlg('Désactiver l’administration', 'Les joueurs retrouvent le mode PA, avec le total que leur fiche avait avant l’activation. Ton registre est conservé si tu réactives plus tard.'))) return;
      await table.adm((st) => { st.adm.on = false; }); return render();
    case 'mj-adm-day': return admSetDay(b.dataset.v === 'm' ? ADM.addMonths(adm.day, 1) : ADM.addDays(adm.day, +b.dataset.v));
    case 'mj-adm-mission': return admMission();
    case 'mj-adm-req': return admDecide(b.dataset.id);
    case 'mj-adm-send': await admRun(ADM.answer(b.dataset.id)); delete ui.admS?.[b.dataset.id]; return toast('Réponse envoyée');
    case 'mj-adm-give': return x && admDecide(null, x);
    case 'mj-adm-adjust': return x && admAdjust(x);
    case 'mj-adm-punish': return x && admPunish(x);
    case 'mj-adm-lift': {
      const l = x && ADM.sanctions(x.c, table.current.state)[+b.dataset.i]; if (!l) return;
      if (!(await confirmDlg('Lever la sanction', `${esc(x.c.nom || 'Sans nom')} en sera prévenu.<br><b>${esc(l.k)}</b> : ${esc(l.txt)}`))) return;
      return admRun(ADM.lift(x.id, l), ADM.leve(l.k));
    }
    case 'mj-adm-alert': {
      const a = admAlerts()[+b.dataset.i]; if (!a) return;
      if (a.k === 'avert') return admPunish(a.x, 'Avertissement');
      if (a.k === 'lever') return admRun(ADM.lift(a.x.id, a.lim), ADM.leve(a.lim.k));
      if (!(await confirmDlg('Promotion', `Promouvoir ${esc(a.x.c.nom)} au grade ${a.grade} ? ${esc(a.txt)}`))) return;
      return admRun(ADM.notify(a.x.id, { kind: 'promotion', titre: `Promotion au grade ${a.grade}`, grant: { kind: 'grade', grade: a.grade } }), 'Promotion envoyée');
    }
  }
}

// ================= Évènements =================
document.addEventListener('click', async (e) => {
  if (dlg.open && dlg.contains(e.target)) return handleDlgClick(e);
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) { if (ui.tab === 'carnet') ui.site = ''; ui.tab = tabBtn.dataset.tab; localStorage.setItem('insmv.tab', ui.tab); render(); window.scrollTo(0, 0); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act; const c = C();
  if (act.startsWith('j-')) return journalAction(act, b);
  if (act.startsWith('adm-')) return admPlayer(act, b, c);
  if (act.startsWith('chat-')) return chatAct(act, b);
  if (act.startsWith('mj-')) return mjAction(act, b);
  if (act.startsWith('table-')) return tableAction(act, b, c);
  if (act.startsWith('sc-') || act.startsWith('lv-')) return scenAction(act, b);
  const i = +b.dataset.i; const key = b.dataset.key;
  switch (act) {
    case 'new': return startGenerator();
    case 'join': return joinDialog();
    case 'newin': return startGenerator(b.dataset.id);
    case 'import': return importFile();
    case 'chars': return charsDialog();
    case 'menu': return menuDialog();
    case 'notif': return notifDialog();
    case 'freeroll': return freeRoll();
    case 'sync': return store.sync({ interactive: true });
    case 'help': return helpDialog(b.dataset.v);
    case 'mode': {
      dialog('Mode de la fiche', Object.entries(MODES).filter(([k]) => k !== 'prog' || !admOn(c)).map(([k, m]) => `<button class="choice ${ui.mode === k ? 'on' : ''}" data-dact="setmode" data-v="${k}">${icon(m.icon)}<span><b>${m.label === 'PA' ? 'Progression (PA)' : m.label === 'Jeu' ? 'Jeu' : 'Libre'}</b><small>${m.desc}</small></span></button>`).join(''));
      return;
    }
    case 'talf': ui.talFilter = b.dataset.v; return render();
    case 'inc': return adjust(b.dataset.k, b.dataset.k === 'multi' ? +key : key, 1);
    case 'dec': return adjust(b.dataset.k, b.dataset.k === 'multi' ? +key : key, -1);
    case 'buy': return buy(b.dataset.k, ['multi', 'pow'].includes(b.dataset.k) ? +key : key, b.dataset.sub);
    case 'carac-info': return dialog(`${R.caracName(c, key)} ${L(carJ(c, key))}`, caracFiche(key, carJ(c, key)));
    case 'tal-info': {
      const m = b.dataset.i !== '' ? c.multi[i] : null; const t = c.tal[key];
      const levels = m ? [['Niveau', 2 + (+m.r || 0)]] : key === 'Langues' ? null : [['Général', talJ(c, key)], ...(t?.spe ? [[t.spe, speJ(c, key)]] : [])];
      return dialog(esc(m?.label ? `${key} : ${m.label}` : key), (ui.tab === 'combat' && TAL_COMBAT[key] ? `<div class="tal-encb"><b>En combat.</b> ${esc(TAL_COMBAT[key])}</div>` : '') + talentFiche(c, key, levels));
    }
    case 'roll-car': return openRoll({ label: R.caracName(c, key), r: carJ(c, key), fx: bonFx(c, ['car:' + key]) });
    case 'roll-tal': {
      const t = c.tal[key];
      const levels = t?.spe ? [['Général', talJ(c, key)], [t.spe, speJ(c, key)]] : null;
      return openRoll({ label: key, r: talJ(c, key), levels, fx: talRollFx(c, key), kind: key === 'Défense' ? 'defense' : undefined });
    }
    case 'roll-multi': { const m = c.multi[i]; return openRoll({ label: `${m.t} (${m.label})`, r: 2 + m.r }); }
    case 'spe': {
      if (ui.mode === 'normal') return;
      const t = (c.tal[key] ||= { r: 0 });
      const v = await ask(key, 'Spécialité (vide pour retirer)', t.spe || '');
      if (v === null) return;
      if (v.trim()) { t.spe = v.trim(); t.sr = Math.max(+t.sr || 0, +t.r || 0); } else { delete t.spe; delete t.sr; }
      return commit();
    }
    case 'multi-edit': {
      if (ui.mode === 'normal') return;
      const v = await ask(c.multi[i].t, 'Intitulé (vide pour supprimer)', c.multi[i].label);
      if (v === null) return;
      if (!v.trim()) c.multi.splice(i, 1); else c.multi[i].label = v.trim();
      return commit();
    }
    case 'add-exo': {
      const items = R.TALENTS.filter((t) => (t.cat === 'e' || t.cat === 'psi') && !c.tal[t.n]).map((t) => ({ label: t.n, sub: (R.TALENT_INFO[t.n] || (t.cat === 'psi' ? R.PSI_POUVOIRS[t.n].join(', ') : '')) }));
      return chooseList('Talent exotique', items, (it) => { c.tal[it.label] = { r: 0 }; commit(); });
    }
    case 'add-multi': { const v = await ask(b.dataset.v, 'Intitulé'); if (v) { c.multi.push({ t: b.dataset.v, label: v, r: isProg() ? 0 : 0 }); commit(); } return; }
    case 'add-lang': {
      const v = await ask('Langue', 'Langue');
      if (!v) return;
      if (isProg()) { // une langue = un rang secondaire
        const av = R.paAvail(c);
        if (c.secCredit > 0) { c.secCredit--; c.pa.log.push({ t: Date.now(), cost: 0, credit: -1, kind: 'lang', label: 'Langue : ' + v }); }
        else if (av >= 1) { c.pa.spent++; c.secCredit = (c.secCredit || 0) + 1; c.pa.log.push({ t: Date.now(), cost: 1, credit: 1, kind: 'lang', label: 'Langue : ' + v }); }
        else return toast('Pas assez de PA');
      }
      c.langues.push(v); return commit();
    }
    case 'lang-del': c.langues.splice(i, 1); return commit();
    // ---- combat ----
    case 'pf': c.pfCur = (c.pfCur ?? R.annexes(c).pf) + +b.dataset.v; return commit();
    case 'pp': c.ppCur = Math.max(0, Math.min(R.ppMax(c) + 20, (c.ppCur ?? R.ppMax(c)) + +b.dataset.v)); return commit();
    case 'pf-full': c.pfCur = R.annexes(c).pf; return commit();
    case 'pp-full': c.ppCur = R.ppMax(c); return commit();
    case 'pp-1': c.ppCur = Math.min(R.ppMax(c), (c.ppCur ?? 0) + 1); return commit();
    case 'pp-to-pf': if ((c.ppCur ?? 0) < 1) return toast('Plus de PP'); c.ppCur--; c.pfCur = Math.min(R.annexes(c).pf, (c.pfCur ?? 0) + 1); return commit();
    case 'hit': return hitDialog();
    case 'wound-add': return chooseList('Blessure', Object.entries(R.BLESSURES).map(([g, w]) => ({ g, label: w.n, sub: `–${w.pf} PF` })), (it) => { addWound(it.g); render(); setTimeout(() => reagir(it.g)); }, { search: false });
    case 'wound-regen': return regenRoll(c, c.blessures[i]);
    case 'wound-soin': return soinRecu(c);
    case 'wound-close': c.blessures[i].ouverte = false; return commit();
    case 'wound-del': c.blessures.splice(i, 1); return commit();
    case 'close-pp': {
      const cost = R.GUERISON[c.blessures[i].g][1];
      if (!RW.payPP(c, cost)) return toast(`Il faut ${cost} PP`);
      c.blessures[i].ouverte = false; toast('Blessure refermée'); return commit();
    }
    case 'close-med': {
      const g = c.blessures[i].g; const d = { BL: 'facile', BG: 'difficile', BF: 'tres', MS: 'incroyable' }[g];
      openRoll({ label: 'Refermer : Médecine', r: talJ(c, 'Médecine'), wound: false });
      rollState.diff = d; rollState.after = (res) => { c.blessures[i].ouverte = false; commit(false); return 'Blessure refermée.'; };
      return showRoll();
    }
    case 'attack': return attackRoll(c, c.armes[i]);
    case 'nues': ui.open.nues = !!b.dataset.v; return render();
    case 'attack-nu': return key === 'Lutte' ? combatTalent(c, 'lutte') : attackRoll(c, natWeapon(key, c));
    case 'tal-cb': return combatTalent(c, key);
    case 'defense': return openRoll({ label: 'Défense', r: talJ(c, 'Défense'), levels: hasFx(c, 'Lutte') ? [['Défense', talJ(c, 'Défense')], ['Corps à corps (lutte)', talJ(c, 'Corps à corps')]] : null, kind: 'defense', fx: defAll(c), after: (res) => `MR de défense <b>${res.mr}</b> à retrancher à celle de l'attaquant.` });
    case 'weapon-add': return weaponDialog();
    case 'weapon-del': c.armes.splice(i, 1); return commit();
    case 'armor-add': return armorDialog();
    case 'armor-del': c.armures.splice(i, 1); return commit();
    case 'armor-toggle': { const x = c.armures[i]; if (x.portee === false && x.mag && !x.mag.perm && !magPay(c, x)) return; x.portee = x.portee === false; return commit(); }
    case 'mag-keep': if (magPay(c, (b.dataset.k === 'arme' ? c.armes : c.armures)[i])) commit(); return;
    case 'mag-porte': c.magie[i].porte = !c.magie[i].porte; return commit();
    case 'mag-del': if (await confirmDlg('Retirer', `Retirer ${esc(c.magie[i].n)} ?`)) { c.magie.splice(i, 1); commit(); } return;
    case 'serv': return servDialog(c, c.servants[i]);
    case 'serv-nb': { const s = c.servants[i]; s.nb = Math.max(0, Math.min(s.max, s.nb + +b.dataset.v)); return commit(); }
    case 'serv-del': if (await confirmDlg('Retirer', `Retirer ${esc(c.servants[i].n)} ?`)) { c.servants.splice(i, 1); commit(); } return;
    case 'portrait-pick': return pickPortrait(!!b.dataset.cam);
    case 'site': ui.tab = 'carnet'; ui.site = b.dataset.v || ''; if (ui.site === 'messages') ui.chatWho = null; localStorage.setItem('insmv.tab', ui.tab); render(); return window.scrollTo(0, 0);
    case 'vie-pick': { c.vie ||= {}; c.vie.q ||= {}; const k = b.dataset.key; c.vie.q[k] = c.vie.q[k] === b.dataset.v ? '' : b.dataset.v; return commit(); }
    case 'portrait-view': return portraitDialog();
    case 'fx-off': if (key === 'Lutte') return talentFx(c, '');
      if (membreWeapon(key) && !RW.payPP(c, 1)) return toast('Il faut 1 PP pour rentrer ce membre');
      c.effets = (c.effets || []).filter((e) => e.n !== key); return commit();
    case 'weapon-hand': { const w = c.armes[i]; if (w.main === false && w.mag && !w.mag.perm && !magPay(c, w)) return; w.main = w.main === false; return commit(); }
    case 'go-sac': ui.tab = 'sac'; localStorage.setItem('insmv.tab', 'sac'); render(); return window.scrollTo(0, 0);
    case 'sac-add': {
      const n = document.getElementById('sac-new')?.value.trim(); if (!n) return toast('Nom de l’objet ?');
      (c.sac ||= []).push({ n, nb: 1 }); return commit();
    }
    case 'sac-gear': (c.sac ||= []).push({ n: b.dataset.v, nb: 1 }); return commit();
    case 'sac-del': c.sac.splice(i, 1); return commit();
    case 'sac-nb': { const it = c.sac[i]; it.nb = Math.max(0, (it.nb ?? 1) + +b.dataset.v); return commit(); }
    // ---- pouvoirs ----
    case 'pow-add': return addPowerDialog();
    case 'pow-del': if (await confirmDlg('Retirer', `Retirer ${esc(c.pouvoirs[i].n)} ?`)) { c.pouvoirs.splice(i, 1); commit(); } return;
    case 'pow-use': case 'pow-att': {
      const p = c.pouvoirs[i]; const d = R.powerDef(p.n); const att = act === 'pow-att' ? powWeapon(p) : null; const cost = att ? attCost(p.n) : powCost(p.n);
      if (p.n === 'Guérison') return guerisonDialog(c, p, cost); // on choisit la blessure avant de payer
      if (!RW.payPP(c, cost, p.tal)) return toast('Pas assez de PP');
      const dure = !att && !!powFx(p.n, p.r); const deja = dure && powActif(c, p.n); // renouvelé : pas de nouveau test
      if (dure) { c.effets = (c.effets || []).filter((e) => e.n !== p.n); c.effets.push({ n: p.n, at: Date.now() }); }
      commit(); // jauge de PP et effets à jour avant d'ouvrir le test
      toast(`${p.n} : –${cost} PP (reste ${c.ppCur})${dure ? ' · effet actif' : ''}`);
      const psiT = psiTal(c, p.n);
      const suite = att ? () => attackRoll(c, att) : p.n === 'Conversion mentale' ? () => convMentale(c, p) : estMental(p) ? () => mentalRoll(c, p)
        : p.r && !POW_DEUX[p.n] && powTest(p.n) && !deja ? () => openRoll({ label: p.n, r: p.r, fx: [...crucifixFx(c, d), ...bonFx(c)] }) : null;
      if (psiT && !deja) return suite ? psiAvant(c, p.n, suite) : openRoll({ label: `${psiT} (activation de ${p.n})`, r: talJ(c, psiT) });
      if (suite) return suite();
      return render();
    }
    case 'pow-roll': { const p = c.pouvoirs[i]; const w = powWeapon(p); if (p.n === 'Guérison') return guerisonDialog(c, p, 0); if (p.n === 'Conversion mentale') return convMentale(c, p, true);
      if (estMental(p)) return mentalRoll(c, p, { gratuit: true }); return w ? attackRoll(c, w) : openRoll({ label: p.n, r: p.r, fx: [...crucifixFx(c, R.powerDef(p.n)), ...bonFx(c)] }); }
    case 'toggle': ui.open[key] = !ui.open[key]; return render();
    case 'dom': c.gradeDom[key] = Math.max(0, Math.min(6, (+c.gradeDom[key] || 0) + +b.dataset.v)); return commit();
    // ---- portail ----
    case 'pa-gain': {
      const n = +document.getElementById('pa-gain').value;
      if (!n) return;
      c.pa.total = (+c.pa.total || 0) + n;
      c.pa.log.push({ t: Date.now(), gain: n, label: document.getElementById('pa-why').value || 'PA reçus' });
      return commit();
    }
    case 'pa-undo': return undoPA();
    case 'adv-buy': return buy(b.dataset.k, ['multi', 'pow'].includes(b.dataset.k) ? +key : key);
    case 'adv-toggle': ui.advClosed = !ui.advClosed; return render();
    case 'adv-plan': return advPlanDialog(c, +b.dataset.v);
    case 'hier-invoke': return invokeDialog(c);
    case 'couv-off': ui.vrai = c.id; return render();
    case 'couv-on': ui.vrai = null; toast('Couverture en place'); return render();
    case 'hier-rules': return hierRulesDialog(c);
    case 'hier-reward': {
      const d = d66(); const row = d66Row(HIERARCHIE.recompenses.table, d);
      return dialog(`Récompense : ${d}`, `<p>${esc(row?.effet || '—')}</p><p class="small muted">${esc(HIERARCHIE.recompenses.table_note || '')} C'est le MJ qui accorde la récompense et en fixe le coût en PA.</p>`);
    }
    case 'lim-add': { const txt = document.getElementById('lim-txt').value.trim(); if (!txt) return; c.limitations.push({ k: document.getElementById('lim-k').value, txt }); return commit(); }
    case 'lim-del': {
      const l = c.limitations[i]; if (!l || !(await confirmDlg('Lever la sanction', `Le MJ a-t-il levé cette sanction ?<br><b>${esc(l.k)}</b> : ${esc(l.txt)}`))) return;
      const j = c.limitations.indexOf(l); if (j >= 0) c.limitations.splice(j, 1); return commit();
    }
    // ---- biblio ----
    case 'btab': ui.biblio = b.dataset.v; ui.q = ''; return render();
    case 'only-access': ui.onlyAccess = b.checked; return render();
    // ---- création ----
    case 'crea-done': {
      const w = R.checks(c);
      if (w.length && !(await confirmDlg('Terminer la création', `Le personnage ne respecte pas tout à fait les règles :<br>• ${w.map(esc).join('<br>• ')}<br><br>Terminer quand même (avec l'accord du MJ) ?`))) return;
      c.creation = 'fini'; c.pfCur = R.annexes(c).pf; c.ppCur = R.ppMax(c); ui.mode = 'normal'; commit(); toast('Création terminée'); return;
    }
    case 'crea-cancel':
      if (!(await confirmDlg('Abandonner', 'Supprimer ce personnage en cours de création ?'))) return;
      store.remove(c.id); ui.mode = 'normal'; render(); return;
  }
});

function handleDlgClick(e) {
  if (dlg.onclick) return; // dialogues avec gestion propre
  const r = e.target.closest('[data-ract]');
  if (r && rollState) {
    const s = rollState; const v = +r.dataset.v;
    if (s.spin && r.dataset.ract !== 'close') return; // rouleaux en train de tourner
    switch (r.dataset.ract) {
      case 'close': dlg.close(); rollState = null; return;
      case 'go': return doRoll();
      case 'suite': return suiteRoll(s, r.dataset.v);
      case 'next': return s.next();
      // Résultat d'une attaque mentale ou spirituelle : MR de la cible, protection, PP regagnés
      case 'vic': s.vic = Math.max(0, (s.vic || 0) + v); s.gain = null; return showRoll();
      case 'prot2': s.prot2 = !s.prot2; s.gain = null; return showRoll();
      case 'gain': s.gain = Math.max(0, Math.min(s.gainMax, s.gainNow + v)); return showRoll();
      case 'prendre': { const ch = C(); if (s.pris != null) return; s.pris = s.gainNow; ch.ppCur = (ch.ppCur ?? R.ppMax(ch)) + s.pris; commit(); return showRoll(); }
      case 'retour': rollState = s.parent; return showRoll();
      case 'talfx': dlg.close(); rollState = null; return talentFx(C(), r.dataset.v);
      case 'r': s.r = Math.max(0, s.r + v); break;
      case 'lvl': s.r = v; break;
      case 'diff': s.diff = r.dataset.v; s.opp = false; break;
      case 'sit': {
        const k = r.dataset.v; const on = s.sit.includes(k);
        s.sit = s.sit.filter((x) => x !== k && !(k.startsWith('charge') && x.startsWith('charge'))); // une seule sorte de charge
        if (!on) s.sit.push(k);
        break;
      }
      case 'fxon': s.fx[v].on = !s.fx[v].on; break;
      case 'opt': s.opt = s.opt === r.dataset.v ? null : r.dataset.v; break;
      case 'dstep': { const i = R.DIFFICULTES.findIndex((d) => d.k === s.diff) + v; if (R.DIFFICULTES[i]) s.diff = R.DIFFICULTES[i].k; break; }
      case 'adj': s.adjOpen = !s.adjOpen; return showRoll(); // n'efface pas le résultat affiché
      case 'opp': s.opp = !s.opp; break;
      case 'oppR': s.oppR = Math.max(0, s.oppR + v); break;
      case 'shift': s.shift += v; break;
      case 'risk': s.risk = Math.max(0, Math.min(R.lvlInt(s.r), s.risk + v)); break;
      case 'wound': s.wound = !s.wound; break;
    }
    s.result = null;
    return showRoll();
  }
  const d = e.target.closest('[data-dact]'); if (!d) return;
  const c = C();
  if (d.dataset.dact.startsWith('notif-')) { notif.toggle(d.dataset.dact.slice(6)).then((m) => { notifDialog(); if (m) toast(m); }); return; }
  switch (d.dataset.dact) {
    case 'notif': return notifDialog();
    case 'close': return closeDlg();
    case 'sel': store.select(d.dataset.id); closeDlg(); ui.mode = 'normal'; ui.screen = 'perso'; localStorage.setItem('insmv.screen', 'perso'); return render();
    case 'mjt': closeDlg(); return enterMJ({ table: d.dataset.id });
    case 'mjhome': closeDlg(); if (store.configured && table.openId) table.close(); ui.mjSec = 'joueurs'; localStorage.setItem('insmv.mjsec', 'joueurs'); return enterMJ();
    case 'mjquit': closeDlg(); ui.screen = 'perso'; localStorage.setItem('insmv.screen', 'perso'); return render();
    case 'newin': closeDlg(); return startGenerator(d.dataset.id);
    case 'newinf': closeDlg(); return startGenerator(d.dataset.id, d.dataset.v);
    case 'join': return joinDialog();
    case 'leave': table.leave(d.dataset.id); return charsDialog();
    case 'sharein': {
      const x = store.list().find((y) => y.id === d.dataset.char); if (!x) return;
      closeDlg(); store.select(x.id); ui.screen = 'perso'; localStorage.setItem('insmv.screen', 'perso');
      return table.share(x, d.dataset.id).then((name) => toast(`${x.nom || 'Fiche'} rejoint la table « ${name} »`))
        .catch((err) => { x.tableErr = errText(err); toast('Partage avec la table impossible : ' + errText(err)); })
        .finally(() => { store.save(); render(); });
    }
    case 'new': closeDlg(); return startGenerator();
    case 'export1': closeDlg(); return download((c.nom || 'personnage').replace(/\W+/g, '_') + '.json', store.exportOne(c));
    case 'exportAll': closeDlg(); return download('insmv-personnages.json', store.exportAll());
    case 'import': closeDlg(); return importFile();
    case 'print': closeDlg(); return printSheet();
    case 'portrait-change': closeDlg(); return pickPortrait(false);
    case 'portrait-cam': closeDlg(); return pickPortrait(true);
    case 'portrait-del':
      closeDlg();
      return confirmDlg('Retirer le portrait', 'Retirer l’image de ce personnage ?').then((ok) => { if (ok) { delete c.portrait; delete c.portraitMini; commit(); } });
    case 'slot': slot.setSlot(!slot.slotPref()); toast(slot.slotPref() ? 'Bandit manchot activé' : 'Dés classiques'); return menuDialog();
    case 'sound': slot.setSound(!slot.soundOn()); toast(slot.soundOn() ? 'Son des dés activé' : 'Son des dés coupé'); if (slot.soundOn()) { slot.sfx.unlock(); slot.sfx.win(); } return menuDialog();
    case 'recrea': closeDlg(); c.creation = 'crea'; return commit();
    case 'cloud': return cloudDialog();
    case 'cfgsave': try { store.setFirebaseConfig(dlg.querySelector('#fbcfg').value); closeDlg(); store.sync({ interactive: true }); render(); } catch (err) { toast(err.message); } return;
    case 'logout': store.disconnect(); return closeDlg();
    case 'setmode': ui.mode = d.dataset.v; closeDlg(); return render();
    case 'delete':
      closeDlg();
      confirmDlg('Supprimer', `Supprimer définitivement ${esc(c.nom)} ?`).then((ok) => { if (ok) { if (c.table) table.unshare(c); store.remove(c.id); render(); } });
      return;
    case 'mj': closeDlg(); return enterMJ();
  }
}
dlg.addEventListener('close', () => { if (!dlg.open) { rollState = null; renderIfLater(); notifPoll(); } });
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-jform]'); if (!f) return;
  e.preventDefault(); journalSubmit(f);
});
document.addEventListener('focusout', (e) => { if ($app.contains(e.target)) renderIfLater(); });

// Champs de formulaire (portail)
document.addEventListener('change', (e) => {
  const el = e.target;
  if (dlg.contains(el)) return;
  if (el.dataset.jf || el.dataset.jt || el.dataset.js || el.dataset.jm) return journalChange(el);
  if (el.dataset.chatf) { (ui.chatForm ||= {})[el.dataset.chatf] = el.type === 'checkbox' ? el.checked : el.value; return; }
  if (el.id === 'mj-note') { table.setNote(el.dataset.key, el.value); return; }
  if (el.id === 'memo-pj' || el.id === 'memo-scen') { ui.memoF[el.id.slice(5)] = el.value; return render(); }
  if (el.id === 'adv-focus') { const c = C(); c.paFocus = el.value; return commit(); }
  if (el.id === 'alea-camp') { ui.aleaCamp = el.value; return render(); }
  if (el.id === 'couv-sup') { const c = C(); if (el.value) c.couverture = { superieur: el.value }; else delete c.couverture; ui.vrai = c.id; return commit(); }
  if (el.id === 'adm-day') return admSetDay(el.value).catch((err) => toast(errText(err)));
  if (el.id === 'mj-camp') { table.setCamp(el.value); ui.aleaCamp = undefined; return render(); }
  if (el.id === 'alea-sup') { ui.aleaSup = el.value; return render(); }
  if (el.dataset.aleaMod) { (ui.aleaMod ||= {})[el.dataset.aleaMod] = el.value; return; }
  if (el.dataset.lvname) { const s = scen.get(ui.scenId); const sc = curScene(s, el.dataset.lvname); if (sc) { sc.nom = el.value.trim() || sc.nom; scen.save(s); } return; }
  if (el.closest('[data-scform]')) return scenChange(el);
  if (el.dataset.sac != null) { const c = C(); const it = c?.sac?.[+el.dataset.sac]; if (it) { it.n = el.value.trim() || it.n; commit(false); } return; }
  const form = el.closest('[data-form]'); if (!form || !el.name) return;
  const c = C(); let v = el.value;
  if (el.name.startsWith('identite.')) c.identite[el.name.slice(9)] = v;
  else if (el.name === 'vie.bg') { (c.vie ||= {}).bg = v; return commit(false); }
  else if (el.name === 'type') { c.type = v; c.tier = 0; c.chance = !!R.TYPES[v].chance; if (!R.TYPES[v].renegat) delete c.apostat; }
  else if (['tier', 'grade'].includes(el.name)) c[el.name] = +v;
  else if (el.name === 'chance' || el.name === 'apostat') c[el.name] = v === '1';
  else c[el.name] = v;
  commit(['type', 'tier', 'grade', 'superieur', 'chance', 'apostat', 'nom'].includes(el.name));
});
// Messagerie : Entrée envoie (au clavier d'ordinateur), Maj + Entrée va à la ligne
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'chat-txt' || (ui.screen === 'mj' ? ui.mjChatWho : ui.chatWho) !== 'contact' || e.key !== 'Enter' || e.shiftKey || e.isComposing || canCamera()) return;
  e.preventDefault(); const b = document.querySelector('[data-act="chat-send"]'); if (b && !b.disabled) chatSend(b);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'chat-txt') { ui.chatDraft = e.target.value; return; }
  if (e.target.id === 'jr-q') { ui.jSearch = e.target.value; return filterJournal(); }
  if (e.target.id === 'vie-q') {
    ui.vieQ = e.target.value; const pos = e.target.selectionStart; render();
    const n = document.getElementById('vie-q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    return;
  }
  if (e.target.id === 'bq') {
    ui.q = e.target.value; const pos = e.target.selectionStart; render();
    const n = document.getElementById('bq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  }
  if (e.target.id === 'alea-q') {
    ui.aleaQ = e.target.value; const pos = e.target.selectionStart; render();
    const n = document.getElementById('alea-q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
  }
  if (e.target.dataset?.aleaMod) (ui.aleaMod ||= {})[e.target.dataset.aleaMod] = e.target.value;
});

store.onStatus((s, info) => {
  if (s.state === 'synced') { // fiche à jour : le courrier en attente peut être appliqué ; connexion tardive : on rejoint la table
    if (jw.id && !jw.stop && jw.err) { const id = jw.id; jw.id = null; jWatch(id); }
    admReceive();
  }
  if (info?.reloaded || (!C() && !dlg.open)) { render(); if (s.state === 'error' || s.state === 'synced') toast(s.message); return; }
  if (s.state === 'error') toast(s.message);
  { const el = document.querySelector('.sync'); if (el) el.className = 'sync ' + s.state; } });
render();
if (store.configured) store.sync();
// Page rechargée en mode MJ : on se rebranche sur la table ouverte (si le compte est toujours connecté)
if (store.configured && ui.screen === 'mj' && table.openId) store.connectedUser().then((u) => { if (u && table.openId && !table.current) table.open(table.openId); }).catch(() => {});
// Lien d'invitation du MJ (…?table=CODE) : on ouvre « Rejoindre », puis on nettoie l'adresse
{
  const { code, infil } = readInvite(location.search);
  if (new URLSearchParams(location.search).get('table')) { history.replaceState(null, '', location.pathname + location.hash); if (store.configured) joinDialog(code, '', infil); }
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
