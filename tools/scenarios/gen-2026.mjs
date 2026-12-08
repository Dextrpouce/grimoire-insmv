// Génère les scénarios « édition 2026 » (dossier « Scénarios 2026/ », non versionné) au format insmv-scenario :
// scenarios/2026-<scénario d'origine>.json, rangés dans leurs propres campagnes de la bibliothèque.
// Scènes : sections numérotées du texte 2026. PNJ : fiches du fichier « – PNJ » (caractéristiques, attaques, pouvoirs),
// placés dans les scènes qui les citent. Lieux : tools/scenarios/lieux-2026.json (par scène), sinon le lieu de la
// scène correspondante du scénario d'origine. Choix possibles : blocs « Choix : … » du texte 2026.
// usage : node tools/scenarios/gen-2026.mjs <racine du projet>
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2] || '.';
const SRC = path.join(root, 'Scénarios 2026');
const R = await import(pathToFileURL(path.resolve(root, 'js/rules.js')).href);
const LIEUX = existsSync(path.join(root, 'tools/scenarios/lieux-2026.json'))
  ? JSON.parse(readFileSync(path.join(root, 'tools/scenarios/lieux-2026.json'), 'utf8')) : {};

// Fichier source (début du nom) → fichier d'origine dans scenarios/ (sans .json), nom affiché
const ORIG = (() => {
  const files = readdirSync(path.join(root, 'scenarios')).filter((f) => f.endsWith('.json') && !f.startsWith('2026-')).map((f) => f.slice(0, -5));
  const find = (p) => files.find((f) => f.startsWith(p)) || null;
  return (src) => {
    let m;
    if ((m = src.match(/^Fire and Ice (\d+)/))) return find(`fire-and-ice-${+m[1]}-`);
    if ((m = src.match(/^Jésus Reviens (\d+)/))) return find(`jesus-reviens-${+m[1]}-`);
    if ((m = src.match(/^Angelots en gelée (\d+)/))) return find(`angelots-${+m[1]}-`);
    if ((m = src.match(/^On Ferme (\d+)/))) return find(`on-ferme-${+m[1]}-`);
    if ((m = src.match(/^Petites Apocalypses (\d+)/))) return find(`petites-apocalypses-${+m[1]}-`);
    if (src.startsWith('Fun in the sun')) return find('livret-ins-1-');
    if (src.startsWith("L'éternité")) return find('livret-ins-2-');
    if (src.startsWith('Les quais de Seine')) return find('livret-mv-1-');
    if (src.startsWith('Notre peuple vaincra')) return find('livret-mv-2-');
    if (src.startsWith('Ce peuple fier')) return find('ecran-');
    return null;
  };
})();
// Adaptations sans fichier propre dans scenarios/ : fichier 2026, scénario dont elles reprennent la trame
const EXTRA = {
  "J'aime beaucoup ce que vous faites (Genève)": ['2026-suisse-1-geneve', 'angelots-2-j-aime-beaucoup', 'Suisse romande (2026) – Genève : J\'aime beaucoup ce que vous faites'],
  'Ça complote à la Bénichon (Fribourg)': ['2026-suisse-2-fribourg-benichon', 'angelots-3-ca-complote', 'Suisse romande (2026) – Fribourg : Ça complote à la Bénichon'],
};

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'");
const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
// Markdown → texte des notes de l'appli (sans gras ni italique, puces « • »)
function plain(md) {
  return md.split('\n').map((l) => l
    .replace(/^#{3,6}\s+(.*)$/, (_, t) => `— ${t} —`)
    .replace(/^>\s?/, '')
    .replace(/^\s*[-*]\s+/, '• ')
    .replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1$2')
    .replace(/^---+$/, '').trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
// Découpe un fichier en sections de titres
function sections(md) {
  const out = []; let cur = { level: 0, title: '', body: [] };
  for (const line of md.split('\n')) {
    const m = line.match(/^(#{1,4})\s+(.*)$/);
    if (m) { out.push(cur); cur = { level: m[1].length, title: m[2].trim(), body: [] }; } else cur.body.push(line);
  }
  out.push(cur);
  return out.map((s) => ({ ...s, body: s.body.join('\n').trim() }));
}
const isSceneTitle = (t) => /^(\d+b?\.\s|(Marches|Michel|Mythopolis|Victor|Final) \d+ –|Entracte|Prologue|Annexe|Rencontre)/.test(t);

// ---- Fiches PNJ ----
const RANGED = /fusil|pistolet|revolver|kalach|uzi|m-?16|m4|famas|flingue|lance-|mitrail|carabine|\barc\b|arbal|grenade|snip|glock|beretta|taser|shotgun|calibre|ak-?47|ak-?12|colt|magnum|luger|lunette|automatique|sig|hk|mp5|p90|drone|tir|desert eagle|winchester|remington|mortier|roquette/i;
const splitTop = (s, sep) => { const out = []; let d = 0, cur = ''; for (const ch of s || '') { if (ch === '(') d++; if (ch === ')') d--; if (sep.includes(ch) && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()).filter(Boolean); };
const POW_IDX = new Map(R.POUVOIRS.map((p) => [p.n.toLowerCase(), p.n]));
function powers(s) {
  return splitTop(s.replace(/\.$/, ''), ',;').map((x) => {
    const m = x.match(/^(.*?)\s+(-?\d+\+?)(\s*\(.*\))?$/);
    const nom = (m ? m[1] + (m[3] || '') : x).trim();
    const key = nom.toLowerCase().replace(/\s+/g, ' ').replace(/^art du combat/, 'art de combat');
    return { n: POW_IDX.get(key) || POW_IDX.get(key.replace(/ \(.*\)$/, '')) || nom, r: m ? R.parseLvl(m[2]) : 0 };
  });
}
const num = (s) => +String(s).replace(/[−–]/g, '-').replace(/[^\d+-]/g, '').replace(/^\+/, '') || 0;
function attacks(s) {
  return splitTop(s.replace(/\.$/, ''), ';').map((x) => {
    const m = x.match(/^(.*?)\s+(\d+\+?)\s*(\((.*)\))?\s*$/);
    if (!m) return null;
    const n = m[1].replace(/[\s:]+$/, '').trim();
    const att = R.parseLvl(m[2]);
    let prec = 0, puis = /corps à corps|poing|mains nues|bagarre/i.test(n) ? -3 : 0, note = '';
    if (m[4]) {
      const ps = m[4].replace(/[−–]/g, '-');
      const a = ps.match(/^\s*([+-]?\d+)\s*\/\s*([+-]?\d+)\s*(.*)$/);
      const b = ps.match(/précision\s*([+-]?\d+).*?puissance\s*([+-]?\d+)/i);
      if (a) { prec = +a[1]; puis = +a[2]; note = a[3].replace(/^[,;\s]+/, ''); } else if (b) { prec = +b[1]; puis = +b[2]; note = ps.replace(/précision\s*[+-]?\d+,?\s*|puissance\s*[+-]?\d+,?\s*/gi, '').trim(); } else note = ps;
    }
    const nom = /^corps à corps$/i.test(n) ? 'Coup de poing' : n;
    return { n: note ? `${nom} (${note.replace(/^,\s*/, '')})` : nom, att, prec, puis, melee: !RANGED.test(n) };
  }).filter(Boolean);
}
function npcType(txt, orig) {
  if (orig?.type) return orig.type;
  const t = norm(txt);
  if (/familier/.test(t)) return 'familier';
  if (/soldat de dieu/.test(t)) return 'soldat';
  if (/serviteur|mage|psionique|sorcier/.test(t)) return 'serviteur';
  if (/zombi|mort-vivant|vampire|goule|squelette/.test(t)) return 'mortvivant';
  if (/demone?\b|demon (de|d')|prince|\bgrade \d/.test(t) && !/\bange\b|archange/.test(t)) return 'demon';
  if (/\bange\b|archange/.test(t)) return 'ange';
  return R.TYPES.humain ? 'humain' : 'humain';
}
function parsePnj(md, sid, origNpcs) {
  const out = [];
  for (const s of sections(md).filter((x) => x.level === 2)) {
    const lines = s.body.split('\n');
    const stat = (k) => { const l = lines.find((x) => new RegExp(`^- \\*\\*${k}`).test(x)); return l ? l.replace(/^- \*\*[^*]+\*\*\s*:?\s*/, '').trim() : ''; };
    const carL = stat('Car\\.');
    const role = (lines.find((l) => /^\*[^*].*\*$/.test(l.trim())) || '').trim().replace(/^\*|\*$/g, '');
    const desc = plain(lines.filter((l) => !/^- \*\*(Car|Attaques?|Pouvoirs|Talents)\b/.test(l) && l.trim() !== `*${role}*`).join('\n'));
    const key = norm(s.title.replace(/\s*\(.*\)$/, '').replace(/[«»"]/g, '').trim());
    const orig = origNpcs.find((n) => norm(n.nom).replace(/[«»"]/g, '').trim() === key) || origNpcs.find((n) => key.length > 3 && norm(n.nom).startsWith(key));
    const n = {
      id: `${sid}-${slug(s.title)}`, nom: s.title, source: role, type: npcType(`${s.title} ${role}`, orig), qty: 1,
      car: { fo: 4, ag: 4, pe: 4, vo: 4, pr: 4, foi: 4 }, def: 4, prot: 0, pfFix: null, pp: 0, seuilsFix: null,
      armes: [], pouvoirs: [], talents: stat('Talents').replace(/\.$/, ''), esquive: false, volonte: false, notes: desc, stats: !!carL,
    };
    if (carL) {
      const parts = carL.split(/\s+—\s+/);
      const v = parts[0].trim().split(/\s+/).map((x) => R.parseLvl(x.replace(/[^\d+-]/g, '')) ?? 4);
      n.car = { fo: v[0], ag: v[1], pe: v[2], vo: v[3], pr: v[4], foi: v[5] };
      for (const p of parts.slice(1)) {
        const m = p.match(/^\*\*([^*]+)\*\*\s*(.*)$/); if (!m) continue;
        const k = m[1].trim(), val = m[2].trim();
        if (k === 'Défense') n.def = R.parseLvl(val.match(/-?\d+\+?/)?.[0] || '2') ?? 4;
        else if (k === 'PF') n.pfFix = num(val);
        else if (k === 'PP') n.pp = num(val);
        else if (k === 'Seuils') { const sv = val.match(/\d+/g); if (sv?.length >= 4) n.seuilsFix = sv.slice(0, 4).map(Number); }
        else if (/^Prot/.test(k)) n.prot = num(val);
      }
      n.armes = attacks(stat('Attaques?'));
      n.pouvoirs = powers(stat('Pouvoirs'));
    } else {
      n.notes = `Pas de caractéristiques dans le scénario (personnage sans combat).${desc ? '\n' + desc : ''}`;
    }
    if (!n.armes.length) n.armes = [{ n: 'Coup de poing', att: n.car.fo, prec: 0, puis: -3, melee: true }];
    const sm = s.body.match(/\bPar groupes? de (\w+)/i); if (sm) { const w = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, huit: 8, dix: 10 }[norm(sm[1])] || +sm[1]; if (w > 1) n.qty = w; }
    out.push(n);
  }
  return out;
}
// Façons de reconnaître un PNJ dans le texte d'une scène
function needles(nom) {
  const out = new Set();
  const clean = (x) => x.replace(/[«»"]/g, '').replace(/,.*$/, '').trim();
  const main = clean(nom.replace(/\s*\(.*\)\s*$/, ''));
  const alias = nom.match(/\(([^)]+)\)/)?.[1];
  // l'alias entre parenthèses ne compte que s'il est un nom propre (« Hercule (Héraclès Merkios) »),
  // pas une précision (« démon de Caym, grade 2 », « dans le lapin blanc », « monde des rêves »)
  const aliasOk = alias && /^[«"]?[A-ZÉÈÀÂÎÔ]/.test(alias) && !/\b(de|du|des|dans|grade|le|la|les)\b/.test(clean(alias));
  for (const x of [main, aliasOk && clean(alias)]) {
    if (!x) continue;
    const y = x.replace(/^(le|la|les|l'|un|une|des)\s*/i, '');
    if (y.length >= 3) out.add(y);
    const first = y.split(/\s+/)[0];
    if (/^[A-ZÉÈÀÂÎÔ]/.test(first) && first.length >= 4 && y.split(/\s+/).length > 1 && !/^(Démons?|Anges?|Soldats?|Zombi|Équipe|Gardes?|Agents?|Policiers?|Hommes?|Monsieur|Madame|Père|Mère|Frère|Sœur|Inspecteur|Capitaine|Docteur|Professeur|Général|Colonel|Commissaire)$/.test(first)) out.add(first);
    const last = y.split(/\s+/).slice(-1)[0];
    if (/^[A-ZÉ]/.test(last) && last.length >= 4 && y.split(/\s+/).length > 1) out.add(last);
  }
  return [...out];
}
const mentions = (text, n) => needles(n.nom).some((w) => {
  const cap = /^[A-ZÉÈÀÂÎÔ]/.test(w);
  const re = new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, cap ? 'u' : 'iu');
  return re.test(cap ? text : norm(text).replace(/'/g, "'")) || (!cap && norm(text).includes(norm(w)));
});

// ---- Scénario ----
function titleScore(a, b) {
  const w = (s) => new Set(norm(s).replace(/^\d+b?\.\s*/, '').split(/[^a-z0-9]+/).filter((x) => x.length > 2));
  const A = w(a), B = w(b); if (!A.size || !B.size) return 0;
  let c = 0; for (const x of A) if (B.has(x)) c++;
  return c / Math.min(A.size, B.size);
}
function build(srcName, md, pnjMd) {
  const base = srcName.replace(/ 2026$/, '');
  const ex = EXTRA[base];
  const origFile = ex ? ex[1] : ORIG(base);
  if (!origFile) throw new Error('scénario d\'origine introuvable : ' + base);
  const orig = JSON.parse(readFileSync(path.join(root, 'scenarios', origFile + '.json'), 'utf8')).scenarios[0];
  const file = ex ? ex[0] : `2026-${origFile}`;
  const sid = `${orig.id}-2026${ex ? '-' + ex[0].split('-').slice(1, 3).join('-') : ''}`;
  const secs = sections(md);
  const title = secs.find((s) => s.level === 1)?.title.replace(/\s*\(édition 2026\)\s*/, '').trim() || base;
  const nom = ex ? ex[2] : `${orig.nom.replace(/\s+–\s+.*$/, '').replace(/^(Fire and Ice|Jésus Reviens !|Angelots en gelée|On Ferme|Petites Apocalypses|Livret INS|Livret MV|Écran du maître)/, '$1 2026')} – ${orig.nom.includes(' – ') ? orig.nom.replace(/^.*?\s+–\s+/, '') : title}`;
  const intro = secs.find((s) => s.level === 1)?.body || '';
  const origNpcs = orig.scenes.flatMap((sc) => sc.npcs);
  const pnjs = pnjMd ? parsePnj(pnjMd, sid, origNpcs) : [];
  // scènes et notes
  const scenes = []; const notes = [plain(intro)]; let resume = ''; let cur = null; let curLevel = 0;
  for (const s of secs.filter((x) => x.level >= 2)) {
    if (isSceneTitle(s.title) && !(s.level === 2 && secs.some((y) => y.level === 3 && isSceneTitle(y.title)) && !/^Entracte/.test(s.title) && !/^\d/.test(s.title))) {
      cur = { title: s.title, text: [s.body] }; curLevel = s.level; scenes.push(cur); continue;
    }
    if (cur && s.level > curLevel) { cur.text.push(`${'#'.repeat(Math.min(6, s.level + 1))} ${s.title}\n${s.body}`); continue; }
    cur = null;
    if (/^Ce qui se passe vraiment/.test(s.title)) resume = plain(s.body);
    if (s.body) notes.push(`${s.title.toUpperCase()}\n${plain(s.body)}`);
    else notes.push(s.title.toUpperCase());
  }
  if (!resume) resume = plain(intro);
  // scènes d'origine correspondantes : titre le plus proche, sinon même rang
  const used = new Set();
  const out = scenes.map((sc, i) => {
    let best = null, bs = 0;
    orig.scenes.forEach((o, k) => { const v = titleScore(sc.title, o.nom); if (v > bs && !used.has(k)) { bs = v; best = k; } });
    if (bs < 0.5) best = null;
    if (best != null) used.add(best);
    const o = best != null ? orig.scenes[best] : null;
    const id = `${sid}-sc${i + 1}`;
    // choix possibles écrits dans le texte 2026 : « > **Choix : question ?** » puis « > - *option* : conséquence »
    const choix = [];
    const text = sc.text.join('\n\n').replace(/^> \*\*Choix ?: ?(.+?)\*\*\s*\n((?:>.*\n?)*)/gm, (_, q, body) => {
      const opts = body.split('\n').map((l) => l.replace(/^>\s?/, '').trim()).filter((l) => /^[-*]\s/.test(l)).map((l) => {
        const m = l.replace(/^[-*]\s+/, '').match(/^\*([^*]+)\*\s*[:.]?\s*(.*)$/);
        return m ? { t: m[1].trim().replace(/[.:]$/, ''), suite: ((x) => x.charAt(0).toUpperCase() + x.slice(1))(plain(m[2]).trim()) } : { t: plain(l.replace(/^[-*]\s+/, '')), suite: '' };
      });
      const qq = q.trim(); choix.push({ id: `${id}-ch${choix.length + 1}`, q: qq.charAt(0).toUpperCase() + qq.slice(1), opts, entry: null });
      return '';
    });
    const npcs = pnjs.filter((n) => mentions(text, n)).map((n) => { const { stats, ...x } = n; return { ...x, id: `${n.id}-${i + 1}` }; });
    // PNJ chiffrés de la scène d'origine sans fiche dans le fichier 2026, toujours cités par le texte 2026
    const nk = (s) => norm(s).replace(/\s*\(.*\)\s*/g, ' ').replace(/[«»"]/g, '').trim();
    for (const on of o?.npcs || []) {
      if (/^(démon|ange|démone) d/i.test(on.nom) || pnjs.some((p) => nk(p.nom) === nk(on.nom)) || !norm(text).includes(nk(on.nom))) continue; // nom complet cité tel quel
      const { typeId, live, ...x } = JSON.parse(JSON.stringify(on));
      npcs.push({ ...x, id: `${sid}-o-${slug(on.nom)}-${i + 1}`, stats: true });
    }
    // combat : comme la scène d'origine ; sinon si le texte en annonce un et qu'un PNJ chiffré y est
    const armed = npcs.some((n) => n.stats || pnjs.find((p) => `${p.id}-${i + 1}` === n.id)?.stats);
    npcs.forEach((n) => delete n.stats);
    const combat = armed && (o ? !!o.combat : /\b(combat|bagarre|fusillade|embuscade|se battre|baston|bataille|ouvrent le feu|attaquent)\b/i.test(text));
    const lieu = LIEUX[file]?.[i + 1] ?? (ex ? '' : o?.lieu || '');
    return { id, nom: sc.title, lieu, notes: plain(text), combat, npcs, live: null, choix };
  });
  // PNJ cités nulle part : scène annexe
  const placed = new Set(out.flatMap((sc) => sc.npcs.map((n) => n.id.replace(/-\d+$/, ''))));
  const rest = pnjs.filter((n) => !placed.has(n.id));
  if (rest.length) {
    const i = out.length + 1;
    out.push({ id: `${sid}-sc${i}`, nom: 'Autres PNJ du scénario', lieu: '', notes: 'PNJ du fichier des personnages qui ne sont cités dans aucune scène en particulier (rencontres, renforts, figurants).', combat: false,
      npcs: rest.map((n) => { const { stats, ...x } = n; return { ...x, id: `${n.id}-${i}` }; }), live: null, choix: [] });
  }
  const now = Date.UTC(2026, 11, 6);
  const s = {
    id: sid, nom, resume, notes: [`Édition 2026 (scénario remis au goût du jour), d'après « ${orig.nom} ».`, ...notes].filter(Boolean).join('\n\n'),
    scenes: out, createdAt: now, updatedAt: now,
  };
  return { file, origFile, s, unplaced: rest.length, pnj: pnjs.length };
}

const list = [];
for (const dir of [SRC, path.join(SRC, 'Suisse romande')]) {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md') && !/ – PNJ\.md$/.test(x))) {
    const name = f.slice(0, -3);
    const pnjF = path.join(dir, `${name} – PNJ.md`);
    list.push(build(name.replace(/ 2026$/, '') + (name.endsWith(' 2026') ? ' 2026' : ''), readFileSync(path.join(dir, f), 'utf8'), existsSync(pnjF) ? readFileSync(pnjF, 'utf8') : ''));
  }
}
for (const x of list) {
  writeFileSync(path.join(root, 'scenarios', x.file + '.json'), JSON.stringify({ format: 'insmv-scenario', version: 1, scenarios: [x.s], bestiaire: [], memoire: [] }, null, 1), 'utf8');
  console.log(`${x.file} : ${x.s.scenes.length} scènes, ${x.pnj} PNJ${x.unplaced ? ` (${x.unplaced} hors scène)` : ''}, lieux vides : ${x.s.scenes.filter((s) => !s.lieu && s.nom !== 'Autres PNJ du scénario').length}`);
}
