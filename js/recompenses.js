// Récompenses matérielles (livre de base, p. 84-89) : armes, armures et objets magiques, lieux, couvertures, serviteurs.
// Une récompense « rw » est une petite description { k, … } : choisie par le joueur (Exiger) ou le MJ, chiffrée par price(),
// puis inscrite sur la fiche par give(). Le module ne contient que des règles, pas d'affichage.
import * as R from './rules.js';

export const RW = [['arme', 'Arme magique'], ['armure', 'Armure ou bouclier magique'], ['talisman', 'Talisman'], ['relique', 'Autre objet magique'],
  ['lieu', 'Lieu ou moyen de transport'], ['couverture', 'Couverture'], ['servant', 'Serviteur ou troupe']];
export const rwName = (k) => RW.find((x) => x[0] === k)?.[1] || '';

// ---- Armes (p. 84-86, tables 28 et 29) ----
export const NIVEAUX = [['mineure', 2, 10, 0], ['majeure', 4, 20, 2], ['ancienne', 6, 35, 3], ['suprême', 8, 50, 4]]; // nom, bonus, PA, grade (4 : supérieurs)
export const ELEMENTS = ['feu', 'givre', 'électricité'];
export const INDEP = [[7, 15], [9, 20], [11, 25], [13, 30]]; // talent de l'arme (rangs), PA
export const TUEUSES = [['d’anges', 20], ['de démons', 20], ['de psis', 10], ['de sorciers', 10], ['de païens vikings', 10], ['de païens égyptiens', 10], ['de païens celtes', 10], ['de païens gréco-romains', 10]];
// Les projectiles se détruisent à l'usage : jamais magiques. Fusée de détresse : idem.
export const ARMES = R.ARMES.filter(([g]) => !['Mains nues', 'Projectiles'].includes(g)).flatMap(([g, l]) => l.filter(([n]) => n !== 'Fusée de détresse').map(([n, prec, puis, q]) => ({ g, n, prec, puis, q })));
const armeOf = (rw) => ARMES.find((w) => w.n === rw.base) || ARMES[0];
export const canElem = (rw) => { const g = armeOf(rw).g; return g === 'Armes de jet' || R.MELEE_GROUPS.includes(g); };
export const canRapide = (rw) => !canElem(rw) && !/multiple/i.test(armeOf(rw).q);
// ---- Armures (p. 85) ----
export const ARMURE_OPT = [['agressive', 'Agressive', 5, 'qui frappe à mains nues subit une attaque de 1d6+1'],
  ['acide', 'Immunité contre l’acide', 4], ['elec', 'Immunité contre l’électricité', 4], ['feu', 'Immunité contre le feu', 4], ['froid', 'Immunité contre le froid', 4],
  ['hyper', 'Hyperdense', 10, 'protège contre les attaques intangibles'], ['legere', 'Légère', 5, 'aucune gêne, même à la nage'], ['perm', 'Permanente', 10, 'toujours là, ne se renvoie pas']];
const armureOf = (rw) => R.ARMURES.find(([n]) => n === rw.base) || R.ARMURES[0];
// ---- Objets (p. 85-86) ----
export const RELIQUES = [
  { id: 'invuln', n: 'Bracelet d’invulnérabilité', pa: 40, d: 'Porté : seuil de blessure légère +2, les autres seuils suivent. Absorbe 1 PP toutes les dix secondes, mais fonctionne encore quand le porteur n’en a plus.' },
  { id: 'samson', n: 'Ceinture de Samson', pa: 15, d: 'Portée par un homme, elle amène sa Force à 5+. Sans effet sur une femme ou sur une Force déjà supérieure. Indestructible.' },
  { id: 'crucifix', n: 'Crucifix d’exorcisme', pa: 12, d: 'Tenu en main par un ange : +4 colonnes pour attaquer spirituellement un démon. Ne donne ni le pouvoir d’exorcisme, ni de bonus pour résister.' },
  { id: 'diademe', n: 'Diadème de persuasion', pa: 20, d: 'Porté : +4 colonnes en Aisance sociale, Baratin, Discussion et Séduction.' },
  { id: 'perle', n: 'Perle de pouvoir', pa: 5, d: 'Contient 10 PP, à utiliser comme les siens, mais pas avec un talisman. Vide, elle se ternit et perd tout pouvoir.' },
  { id: 'plume', n: 'Plume de vol', pa: 24, d: 'Le porteur vole comme avec le pouvoir Vol au niveau 1, sans dépenser de PP.' },
  { id: 'sablier', n: 'Sablier de Kronos', pa: 60, d: 'Retourné, il fait vivre trois minutes d’un futur possible, puis revenir au moment de départ ; les blessures reçues, et même la mort, sont conservées. Une fois par semaine. Invulnérable.' },
];
export const DIADEME = ['Aisance sociale', 'Baratin', 'Discussion', 'Séduction'];
// ---- Talismans (p. 85) : pouvoir au niveau 2 pour le prix de trois rangs ; ni invariable, ni permanent ----
export const talismans = (c) => R.POUVOIRS.filter((d) => !d.multi && d.a && d.a.special == null && !R.isInvariable(d) && !/permanent/.test(d.act || '') && R.powerUnitCost(c, d) > 0);
// ---- Avantages matériels (p. 87) ----
export const LIEUX = ['Boutique de luxe', 'Château restauré ou manoir', 'École privée', 'Église', 'Hangar', 'Immeuble d’habitation', 'Local d’œuvre caritative', 'Maison individuelle', 'Monument historique', 'Parc', 'Salle de concert', 'Jet privé', 'Yacht', 'Chevaux', 'Voitures de course'];
export const COUVERTURES = ['Ambassadeur', 'Chef d’un laboratoire ou d’un centre de recherche', 'Conservateur d’un musée', 'Directeur d’un casino ou d’une boîte de nuit', 'Directeur d’un grand hôtel ou d’un restaurant', 'Directeur d’un hôpital', 'Directeur d’une usine', 'Doyen d’université', 'Haut responsable d’une organisation gouvernementale ou internationale', 'Haut responsable d’une organisation humanitaire ou écologique', 'Haut responsable d’une organisation policière'];
export const hasCouverture = (c) => /^Couverture : /m.test(c.possessions || '');
// ---- Serviteurs et troupes (p. 88-89) ; best : fiche du bestiaire ----
export const SERVANTS = [
  { id: 'contact', n: 'Contact humain', pa: 6, nb: 1, d: 'Fournit informations, services et influence.', ex: ['Avocat', 'Célébrité du cinéma ou de la musique', 'Commissaire de police', 'Hacker', 'Journaliste', 'Mafioso', 'Militaire', 'Politicien', 'Présentateur TV', 'Procureur'] },
  { id: 'groupe', n: 'Groupe d’humains', pa: 6, nb: 10, d: 'Une dizaine de personnes qui ignorent en général ta nature. Pertes remplacées au rythme d’une par mois.', ex: ['Bikers', 'Fans de hard', 'Miliciens', 'Police municipale', 'Punks', 'Royalistes', 'Service d’ordre', 'Skinheads', 'Syndicalistes'] },
  { id: 'serviteur', n: 'Serviteur de Dieu', pa: 6, nb: 1, camp: 'ange', best: 'serviteur-dieu', d: 'Humain au service du Bien. Remplacé en 2d6 semaines s’il meurt.' },
  { id: 'soldats', n: 'Équipe de soldats de Dieu', pa: 12, nb: 6, camp: 'ange', best: 'soldat-dieu', d: 'Six soldats. Pertes remplacées au rythme d’un par semaine.' },
  { id: 'morts', n: 'Troupe de morts-vivants', pa: 6, nb: 10, camp: 'demon', best: 'mort-vivant', d: 'Une dizaine de morts-vivants : obéissants, mais stupides et voyants.' },
  { id: 'fam-animal', n: 'Familier animal', pa: 6, nb: 1, camp: 'demon', best: 'familier-animal', d: 'Chat, rat, corbeau… Remplacé en 2d6 semaines s’il meurt.' },
  { id: 'fam-objet', n: 'Familier sous forme d’objet', pa: 6, nb: 1, camp: 'demon', best: 'familier-objet', d: 'Peluche, voiture, grille-pain… Remplacé en 2d6 semaines s’il est détruit.' },
  { id: 'fam-humain', n: 'Familier sous forme humaine', pa: 6, nb: 1, camp: 'demon', best: 'familier-humain', d: 'Homme à tout faire des démons. Remplacé en 2d6 semaines s’il meurt.' },
];
export const servantsFor = (c) => SERVANTS.filter((s) => !s.camp || s.camp === R.typeOf(c).camp);
export const servantDef = (id) => SERVANTS.find((s) => s.id === id);

// Valeurs de départ du formulaire
export function blank(k, c) {
  return { arme: { k, base: 'Épée longue', niv: 0 }, armure: { k, base: 'Veste de Kevlar', opt: [] }, talisman: { k, pow: '' }, relique: { k, id: 'perle' },
    lieu: { k, txt: '' }, couverture: { k, txt: '' }, servant: { k, id: R.typeOf(c).camp === 'demon' ? 'fam-animal' : 'serviteur', nom: '' } }[k];
}
// Retire les options que l'arme choisie ne peut pas avoir
export function clean(rw) {
  if (rw.k === 'arme') { if (!canElem(rw)) delete rw.elem; if (!canRapide(rw)) delete rw.rapide; }
  return rw;
}
// Coût en PA du livre ; null : objet inventé, à chiffrer par le MJ
export function price(rw, c) {
  switch (rw.k) {
    case 'arme': return NIVEAUX[rw.niv || 0][2] + (rw.elem ? 10 : 0) + (INDEP.find((x) => x[0] === rw.ind)?.[1] || 0) + (rw.perm ? 20 : 0) + (rw.rapide ? 10 : 0) + (TUEUSES.find((x) => x[0] === rw.tue)?.[1] || 0);
    case 'armure': return 10 + ARMURE_OPT.filter(([id]) => rw.opt?.includes(id)).reduce((t, x) => t + x[2], 0);
    case 'talisman': return rw.pow ? 3 * R.powerUnitCost(c, R.powerDef(rw.pow)) : 0;
    case 'relique': return RELIQUES.find((x) => x.id === rw.id)?.pa ?? null;
    case 'lieu': return 4;
    case 'couverture': return 6;
    case 'servant': return servantDef(rw.id).pa;
  }
  return 0;
}
// Table 29 : PP par minute pour garder une arme ou une armure invoquée
export const ppInvoc = (pa) => Math.max(1, Math.min(5, Math.floor(pa / 10)));
const adj = (c) => (R.typeOf(c).camp === 'demon' ? 'maudit' : 'béni');
const sorte = (rw, c) => (/bouclier|pavois/i.test(rw.base) ? 'bouclier ' + adj(c) : 'armure ' + adj(c) + 'e');
export function label(rw, c) {
  switch (rw.k) {
    case 'arme': return `${rw.nom || rw.base} (arme ${adj(c)}e ${NIVEAUX[rw.niv || 0][0]}${armeProps(rw).map((x) => ', ' + x).join('')})`;
    case 'armure': return `${rw.nom || rw.base} (${sorte(rw, c)}${ARMURE_OPT.filter(([id]) => rw.opt?.includes(id)).map((x) => ', ' + x[1].toLowerCase()).join('')})`;
    case 'talisman': return `Talisman : ${rw.pow} 2`;
    case 'relique': return RELIQUES.find((x) => x.id === rw.id)?.n || rw.nom || 'Objet magique';
    case 'lieu': return rw.txt;
    case 'couverture': return `Couverture : ${rw.txt}`;
    case 'servant': return `${servantDef(rw.id).n}${rw.nom ? ' : ' + rw.nom : ''}`;
  }
  return '';
}
const armeProps = (rw) => [rw.elem && `élémentaire (${rw.elem})`, rw.ind && `indépendante ${R.lvl(rw.ind)}`, rw.perm && 'permanente', rw.rapide && 'rapide', rw.tue && `tueuse ${rw.tue}`].filter(Boolean);
// Ce qui manque pour valider ('' : complet)
export function missing(rw) {
  if (rw.k === 'talisman' && !rw.pow) return 'Choisis le pouvoir du talisman';
  if (rw.k === 'lieu' && !rw.txt?.trim()) return 'Précise le lieu ou le véhicule';
  if (rw.k === 'couverture' && !rw.txt?.trim()) return 'Précise la couverture';
  if (rw.k === 'relique' && rw.id === 'autre' && !rw.nom?.trim()) return 'Donne un nom à l’objet';
  return '';
}
// Restrictions du livre ('' : aucune). Le joueur est bloqué, le MJ seulement prévenu
export function restriction(rw, c) {
  if (rw.k === 'arme') { const g = NIVEAUX[rw.niv || 0][3]; if (g === 4) return 'Arme réservée aux archanges et aux princes-démons.'; if ((+c.grade || 0) < g) return `Arme réservée au grade ${g}.`; }
  if (rw.k === 'couverture' && hasCouverture(c)) return 'Un personnage ne peut posséder qu’une couverture.';
  if (rw.k === 'relique' && rw.id === 'crucifix' && R.typeOf(c).camp !== 'ange') return 'Le crucifix ne sert qu’aux anges.';
  if (rw.k === 'relique' && rw.id === 'sablier' && c.superieur !== 'Kronos') return 'Kronos confie ce sablier à ses propres serviteurs.';
  return '';
}

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
// Inscrit la récompense sur la fiche. Renvoie la phrase affichée au joueur
export function give(c, rw) {
  const n = label(rw, c); const pa = price(rw, c);
  switch (rw.k) {
    case 'arme': {
      const w = armeOf(rw); const b = NIVEAUX[rw.niv || 0][1]; const melee = R.MELEE_GROUPS.includes(w.g);
      const q = [w.q, rw.rapide && 'Attaque multiple', ...armeProps(rw)].filter(Boolean).join(', ');
      c.armes.push({ n: rw.nom || `${w.n} (arme ${adj(c)}e)`, talent: melee ? 'Combat' : 'Tir', spe: w.g.toLowerCase(), prec: w.prec + b, puis: w.puis + b, melee, q, main: !!rw.perm,
        mag: { pa, perm: !!rw.perm, elem: rw.elem || '', ind: rw.ind || 0, tue: rw.tue || '' } });
      return `Dans ton Sac : ${n}`;
    }
    case 'armure': {
      const [base, p, f, q] = armureOf(rw); const has = (id) => rw.opt?.includes(id);
      const q2 = [q.replace(/,? ?(cassante|fragile|renforcée?)/gi, '').replace('—', '').replace(/: *$/, '').trim(), 'renforcée', 'indestructible', ...ARMURE_OPT.filter(([id]) => has(id)).map((x) => x[1].toLowerCase() + (x[3] && x[0] !== 'perm' ? ` (${x[3]})` : ''))].filter(Boolean).join(', ');
      c.armures.push({ n: rw.nom || `${base} (${sorte(rw, c)})`, p: p + 3, fmin: has('legere') ? '' : f, q: q2, portee: has('perm'), mag: { pa, perm: has('perm') } });
      return `Dans ton Sac : ${n}`;
    }
    case 'talisman': c.pouvoirs.push({ n: rw.pow, r: 4, free: true, tal: true }); return `Dans tes Pouvoirs : ${n}`;
    case 'relique': {
      const d = RELIQUES.find((x) => x.id === rw.id);
      (c.magie ||= []).push({ id: uid(), rel: d ? d.id : '', n: d ? d.n : rw.nom, d: d ? d.d : rw.d || '', porte: false, ...(rw.id === 'perle' ? { pp: 10 } : {}) });
      return `Dans ton Sac : ${n}`;
    }
    case 'servant': {
      const d = servantDef(rw.id);
      (c.servants ||= []).push({ id: uid(), t: d.id, n: rw.nom || d.n, nb: d.nb, max: d.nb, bl: [] });
      return `À ton service : ${n}`;
    }
    case 'lieu': case 'couverture': c.possessions = [c.possessions, n].filter(Boolean).join('\n'); return `Dans tes possessions : ${n}`;
  }
  return '';
}

// ---- PP : la perle de pouvoir portée est vidée d'abord (jamais pour un talisman) ----
const perles = (c) => (c.magie || []).filter((o) => o.rel === 'perle' && o.porte && o.pp > 0);
export const ppDispo = (c, tal = false) => (c.ppCur ?? R.ppMax(c)) + (tal ? 0 : perles(c).reduce((t, o) => t + o.pp, 0));
export function payPP(c, cost, tal = false) {
  if (ppDispo(c, tal) < cost) return false;
  let left = +cost || 0;
  if (!tal) for (const o of perles(c)) { const k = Math.min(o.pp, left); o.pp -= k; left -= k; }
  c.ppCur = (c.ppCur ?? R.ppMax(c)) - left;
  return true;
}
